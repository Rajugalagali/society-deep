import { useNavigate } from "react-router-dom";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import { EmptyState, LoadingBlock, PageHeader, useToast } from "../components/UI";

const CHANNELS = [
  { key: "inapp", label: "In-App Alerts", icon: "bell", tone: "amber" },
  { key: "email", label: "Email Messaging", icon: "mail", tone: "blue" },
  { key: "push", label: "Push (FCM)", icon: "bell", tone: "pink" },
  { key: "sms", label: "SMS Gateway", icon: "message", tone: "green" },
];

const CHANNEL_MAP = Object.fromEntries(CHANNELS.map((c) => [c.key, c]));

export default function NotificationSettings() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, reload } = useFetch("/api/notification-templates");
  const templates = data?.templates || [];

  const toggle = async (template) => {
    try {
      await apiSend(`/api/notification-templates/${template.id}`, { enabled: !template.enabled }, "PATCH");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page notify-page">
      <PageHeader
        title="Notification Settings"
        description="Manage system-wide notification templates, channels, and recipients."
      />

      <div className="sub-tabs">
        <span className="sub-tab active">Notification Templates</span>
      </div>

      {loading && !data ? (
        <LoadingBlock rows={4} />
      ) : !templates.length ? (
        <EmptyState icon="bell" title="No templates" description="Notification templates will appear here." />
      ) : (
        <div className="notify-grid">
          {templates.map((template) => (
            <article key={template.id} className="notify-card">
              <header>
                <span className="notify-mark"><Icon name="bell" size={16} /></span>
                <div>
                  <strong>{template.name}</strong>
                  <span>{template.keyLabel || template.name}</span>
                </div>
                <label className={`live-toggle ${template.enabled ? "on" : ""}`}>
                  <input type="checkbox" checked={Boolean(template.enabled)} onChange={() => toggle(template)} />
                  <i />
                </label>
              </header>

              <div className="notify-meta">
                <div>
                  <p><Icon name="users" size={13} /> Recipients</p>
                  <div className="notify-chips">
                    {(template.recipients || []).slice(0, 3).map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                    {(template.recipients || []).length > 3 && (
                      <em>+{(template.recipients || []).length - 3} more</em>
                    )}
                  </div>
                </div>
                <div>
                  <p><Icon name="megaphone" size={13} /> Channels</p>
                  <div className="notify-channels">
                    {(template.channels || []).map((key) => {
                      const channel = CHANNEL_MAP[key];
                      if (!channel) return null;
                      return (
                        <span key={key} className={`notify-channel ${channel.tone}`} title={channel.label}>
                          <Icon name={channel.icon} size={13} />
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button type="button" className="notify-configure" onClick={() => navigate(`/notifications/${template.id}`)}>
                <Icon name="settings" size={15} />
                Configure Template
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
