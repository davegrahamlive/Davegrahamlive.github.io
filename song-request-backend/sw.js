self.addEventListener("push",event=>{
 let data={};try{data=event.data?event.data.json():{};}catch{data={body:event.data?.text()||"A new song request has arrived."};}
 event.waitUntil(self.registration.showNotification(data.title||"Dave Graham Live — Song Requests",{
  body:data.body||"A new song request has arrived.",icon:"/LOGO3.png",badge:"/LOGO3.png",
  tag:data.requestId?"song-request-"+data.requestId:"song-request-alert",renotify:false,silent:true,
  data:{url:data.url||"https://davegrahamlive.com/song-request-backend/admin.html"}
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();const target=event.notification.data?.url||"https://davegrahamlive.com/song-request-backend/admin.html";
 event.waitUntil((async()=>{const open=await clients.matchAll({type:"window",includeUncontrolled:true});for(const c of open){if("focus" in c){await c.focus();return;}}if(clients.openWindow)await clients.openWindow(target);})());
});