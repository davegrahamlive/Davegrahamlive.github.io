-- Song request pricing: 3 free songs per show, then $20 per block of 3.
-- Apply only after review and explicit production approval.
alter table public.requests
  add column if not exists email_hash text,
  add column if not exists show_started_at timestamptz,
  add column if not exists requested_song_count smallint not null default 0,
  add column if not exists payment_status text not null default 'free',
  add column if not exists payment_amount integer not null default 0,
  add column if not exists payment_blocks smallint not null default 0,
  add column if not exists payment_updated_at timestamptz;

create index if not exists requests_email_show_idx on public.requests (email_hash, show_started_at, submitted_at);
create unique index if not exists requests_submission_key_uidx on public.requests (submission_key) where submission_key is not null;
alter table public.requests drop constraint if exists requests_payment_status_check;
alter table public.requests add constraint requests_payment_status_check check (payment_status in ('free','pending','paid_venmo','paid_bucket','waived'));

create or replace function public.submit_song_request(
 p_first_name text,p_email_hash text,p_email text,p_newsletter_consent boolean,
 p_contribution_type text,p_write_in_request text,p_songs jsonb,p_submission_key uuid,p_show_started_at timestamptz
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_existing public.requests%rowtype; v_request_id uuid;
 v_total integer:=0; v_paid_blocks integer:=0; v_pending_blocks integer:=0;
 v_unlocked integer:=3; v_new_total integer:=0; v_new_blocks integer:=0;
 v_amount_due integer:=0; v_last_submitted timestamptz;
 v_song_count integer:=jsonb_array_length(coalesce(p_songs,'[]'::jsonb))
   + case when nullif(trim(coalesce(p_write_in_request,'')),'') is null then 0 else 1 end;
begin
 if p_submission_key is null or p_email_hash is null or p_email_hash='' or p_show_started_at is null then
  return jsonb_build_object('ok',false,'status',400,'error','Please retry your submission.');
 end if;
 select * into v_existing from public.requests where submission_key=p_submission_key limit 1;
 if found then
  select coalesce(sum(payment_blocks),0) into v_pending_blocks from public.requests
   where email_hash=p_email_hash and show_started_at=p_show_started_at and payment_status='pending';
  return jsonb_build_object('ok',true,'requestId',v_existing.id,'paymentStatus',v_existing.payment_status,'amountDue',v_pending_blocks*20);
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_email_hash||'|'||p_show_started_at::text,0));
 select * into v_existing from public.requests where submission_key=p_submission_key limit 1;
 if found then
  select coalesce(sum(payment_blocks),0) into v_pending_blocks from public.requests
   where email_hash=p_email_hash and show_started_at=p_show_started_at and payment_status='pending';
  return jsonb_build_object('ok',true,'requestId',v_existing.id,'paymentStatus',v_existing.payment_status,'amountDue',v_pending_blocks*20);
 end if;
 select coalesce(sum(requested_song_count),0),
  coalesce(sum(payment_blocks) filter(where payment_status in('paid_venmo','paid_bucket','waived')),0),
  coalesce(sum(payment_blocks) filter(where payment_status='pending'),0),max(submitted_at)
 into v_total,v_paid_blocks,v_pending_blocks,v_last_submitted
 from public.requests where email_hash=p_email_hash and show_started_at=p_show_started_at;
 if v_last_submitted is not null and v_last_submitted>now()-interval '30 seconds' then
  return jsonb_build_object('ok',false,'status',429,'error','Please wait 30 seconds between song-request submissions.');
 end if;
 v_new_total:=v_total+v_song_count;
 v_unlocked:=3+3*(v_paid_blocks+v_pending_blocks);
 if v_new_total>v_unlocked then
  if v_pending_blocks>0 then
   return jsonb_build_object('ok',false,'status',409,'error','Your previous $20 song block is still pending. Please settle it with Dave before requesting another paid block.');
  end if;
  v_new_blocks:=ceil((v_new_total-v_unlocked)::numeric/3)::integer;
 end if;
 v_amount_due:=(v_pending_blocks+v_new_blocks)*20;
 insert into public.requests(first_name,contribution_type,contribution_note,write_in_request,status,newsletter_consent,email,submission_key,email_hash,show_started_at,requested_song_count,payment_status,payment_amount,payment_blocks)
 values(trim(p_first_name),coalesce(p_contribution_type,'none'),
  case when p_contribution_type='cash' then 'Cash tip claimed — verify at venue' else 'None' end,
  nullif(trim(coalesce(p_write_in_request,'')),''),'New',coalesce(p_newsletter_consent,false),
  case when coalesce(p_newsletter_consent,false) then p_email else null end,p_submission_key,p_email_hash,p_show_started_at,v_song_count,
  case when v_new_blocks>0 then 'pending' else 'free' end,v_new_blocks*20,v_new_blocks)
 returning id into v_request_id;
 insert into public.request_songs(request_id,song_title,artist,sort_order)
 select v_request_id,item->>'song_title',item->>'artist',coalesce((item->>'sort_order')::smallint,ordinality::smallint)
 from jsonb_array_elements(coalesce(p_songs,'[]'::jsonb)) with ordinality as songs(item,ordinality);
 return jsonb_build_object('ok',true,'requestId',v_request_id,
  'paymentStatus',case when v_new_blocks>0 then 'pending' else 'free' end,'amountDue',v_amount_due);
end;
$$;
revoke all on function public.submit_song_request(text,text,text,boolean,text,text,jsonb,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.submit_song_request(text,text,text,boolean,text,text,jsonb,uuid,timestamptz) to service_role;
