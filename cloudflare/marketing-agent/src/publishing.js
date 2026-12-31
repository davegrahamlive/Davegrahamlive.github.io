// Reports configuration readiness only. Never returns credential values.
// Publishing adapters are deliberately not invoked by this endpoint.
const providers = [
  {
    id: "facebook_profile",
    label: "Facebook personal profile",
    mode: "existing_imac_bridge",
    required: ["DGL_BRIDGE_URL", "DGL_BRIDGE_SECRET"],
    note: "Retains the existing iMac Media Bridge workflow."
  },
  {
    id: "facebook_page",
    label: "Facebook Page",
    mode: "meta_graph_api",
    required: ["META_PAGE_ID", "META_PAGE_ACCESS_TOKEN"],
    note: "Official Page publishing API; does not publish to personal profiles."
  },
  {
    id: "instagram",
    label: "Instagram",
    mode: "meta_graph_api",
    required: ["META_IG_USER_ID", "META_PAGE_ACCESS_TOKEN"],
    note: "Requires an eligible professional account and Meta permissions."
  },
  {
    id: "tiktok",
    label: "TikTok",
    mode: "content_posting_api",
    required: ["TIKTOK_ACCESS_TOKEN", "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
    note: "Direct posting also requires approved app permissions and creator consent."
  },
  {
    id: "youtube",
    label: "YouTube",
    mode: "youtube_data_api",
    required: ["YOUTUBE_ACCESS_TOKEN"],
    note: "Video upload requires authorized OAuth access and media upload handling."
  }
];

export function getPublishingCapabilities(env) {
  return providers.map(provider => {
    const missing = provider.required.filter(name => !env[name]);
    return {
      id: provider.id,
      label: provider.label,
      mode: provider.mode,
      configured: missing.length === 0,
      missing_configuration: missing,
      note: provider.note,
      dispatch_enabled: false
    };
  });
}
