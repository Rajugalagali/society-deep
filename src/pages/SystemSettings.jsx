import { useEffect, useRef, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import { Button, Field, Input, LoadingBlock, PageHeader, useToast } from "../components/UI";

const TABS = [
  { key: "general", label: "General", icon: "globe" },
  { key: "payments", label: "Payments", icon: "creditCard" },
  { key: "storage", label: "Storage", icon: "cloud" },
  { key: "channels", label: "Channels", icon: "megaphone" },
  { key: "security", label: "Security", icon: "shield" },
  { key: "cms", label: "Frontend CMS", icon: "layout" },
  { key: "mobile", label: "Mobile App", icon: "phone" },
  { key: "addons", label: "Addons", icon: "package" },
];

const CMS_NAV = [
  { key: "hero", label: "Hero Banner", hint: "Main banner, subtitle & stats", icon: "image" },
  { key: "visibility", label: "Section Visibility", hint: "Enable or disable sections", icon: "sparkles" },
  { key: "cta", label: "CTA & Mobile Apps", hint: "Bottom CTA & store links", icon: "phone" },
  { key: "legal", label: "Legal Pages", hint: "Privacy, Terms, Policies", icon: "shield" },
  { key: "privacy", label: "Privacy & Consent", hint: "Cookie banner, GDPR popup", icon: "lock" },
  { key: "social", label: "Social Links", hint: "Footer social handles", icon: "link" },
  { key: "shortcuts", label: "CMS Shortcuts", hint: "Features, FAQs, Testimonials", icon: "layout" },
];

const PLACEHOLDERS = {
  general: {
    title: "General",
    copy: "Application name, timezone, locale, and branding defaults.",
    fields: [
      ["Application name", "Societify"],
      ["Support email", "support@societify.app"],
      ["Timezone", "Asia/Kolkata"],
      ["Default locale", "en"],
    ],
  },
  payments: {
    title: "Payments",
    copy: "Gateway credentials and settlement preferences.",
    fields: [
      ["Default gateway", "Razorpay"],
      ["Merchant ID ***", "••••••••••••"],
      ["Currency", "INR"],
      ["Settlement cycle", "T+2"],
    ],
  },
  storage: {
    title: "Storage",
    copy: "Media disk, upload limits, and CDN settings.",
    fields: [
      ["Driver", "local"],
      ["Max upload", "50M"],
      ["CDN URL ***", "••••••••••••"],
      ["Public disk", "uploads"],
    ],
  },
  channels: {
    title: "Channels",
    copy: "Email, SMS, and push notification providers.",
    fields: [
      ["Mailer", "SMTP"],
      ["SMS gateway", "MSG91"],
      ["FCM project ***", "••••••••••••"],
      ["From name", "Societify"],
    ],
  },
  security: {
    title: "Security",
    copy: "Session, 2FA, and password policy.",
    fields: [
      ["Session lifetime", "120 minutes"],
      ["Two-factor auth", "Optional"],
      ["Password min length", "8"],
      ["Allowed origins", "*.monkeycode-ai.live"],
    ],
  },
  mobile: {
    title: "Mobile App",
    copy: "Store listings and deep-link configuration.",
    fields: [
      ["Android package", "app.societify.android"],
      ["iOS bundle ID", "app.societify.ios"],
      ["Play Store URL", "https://play.google.com/store"],
      ["App Store URL", "https://apps.apple.com"],
    ],
  },
  addons: {
    title: "Addons",
    copy: "Installed modules and license-gated features.",
    fields: [
      ["Visitor kiosk", "Enabled"],
      ["White label", "Enabled"],
      ["Delivery desk", "Enabled"],
      ["Ads network", "Enabled"],
    ],
  },
};

function DemoFields({ title, copy, fields }) {
  return (
    <section className="ss-panel">
      <header className="ss-panel-head">
        <div>
          <h2>{title}</h2>
          <p>{copy}</p>
        </div>
      </header>
      <div className="ss-form ss-form-2">
        {fields.map(([label, value]) => (
          <Field key={label} label={label}>
            <Input value={value} readOnly disabled />
          </Field>
        ))}
      </div>
    </section>
  );
}

export default function SystemSettings() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/system-settings");
  const [tab, setTab] = useState("cms");
  const [cmsNav, setCmsNav] = useState("hero");
  const [cms, setCms] = useState(null);
  const fileRef = useRef(null);
  const demo = data?.demo !== false;

  useEffect(() => {
    if (data?.cms) setCms(data.cms);
  }, [data]);

  const setHero = (key) => (e) => {
    if (demo) return;
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setCms((c) => ({ ...c, hero: { ...c.hero, [key]: value } }));
  };

  const setStat = (index, key) => (e) => {
    if (demo) return;
    setCms((c) => {
      const stats = c.hero.stats.map((s, i) => (i === index ? { ...s, [key]: e.target.value } : s));
      return { ...c, hero: { ...c.hero, stats } };
    });
  };

  const setPath = (path, key) => (e) => {
    if (demo) return;
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setCms((c) => ({ ...c, [path]: { ...c[path], [key]: value } }));
  };

  const pickImage = (file) => {
    if (demo) return toast("Settings are read-only in demo mode", "error");
    if (!file) return;
    setCms((c) => ({ ...c, hero: { ...c.hero, imageName: file.name } }));
  };

  const save = async () => {
    if (demo) return toast("Settings are read-only in demo mode", "error");
    try {
      await apiSend("/api/system-settings", { cms }, "PUT");
      toast("System settings saved");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  if (loading && !data) {
    return (
      <div className="page">
        <PageHeader title="System Settings" description="Configure your application preferences, integrations, and content." />
        <LoadingBlock rows={10} />
      </div>
    );
  }

  const hero = cms?.hero || {};
  const stats = hero.stats || [];
  const sections = cms?.visibility || {};
  const cta = cms?.cta || {};
  const legal = cms?.legal || {};
  const privacy = cms?.privacy || {};
  const social = cms?.social || {};
  const shortcuts = cms?.shortcuts || [];

  return (
    <div className="page ss-page">
      <PageHeader
        title="System Settings"
        description="Configure your application preferences, integrations, and content."
      >
        <span className="ss-demo"><Icon name="lock" size={13} /> Disabled in Demo</span>
      </PageHeader>

      <div className="ss-warn">
        Settings are read-only in demo mode. Fields marked *** contain hidden values for security.
      </div>

      <nav className="ss-tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`ss-tab ${tab === item.key ? "active" : ""}`}
            onClick={() => setTab(item.key)}
          >
            <Icon name={item.icon} size={14} />
            {item.label}
          </button>
        ))}
      </nav>

      {tab !== "cms" && PLACEHOLDERS[tab] && <DemoFields {...PLACEHOLDERS[tab]} />}

      {tab === "cms" && (
        <div className="ss-cms">
          <nav className="ss-cms-nav">
            {CMS_NAV.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`ss-cms-item ${cmsNav === item.key ? "active" : ""}`}
                onClick={() => setCmsNav(item.key)}
              >
                <Icon name={item.icon} size={15} />
                <span>
                  <strong>{item.label}</strong>
                  <em>{item.hint}</em>
                </span>
              </button>
            ))}
          </nav>

          <div className="ss-cms-body">
            {cmsNav === "hero" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="image" size={16} /> Hero Section</h2>
                    <p>Configure the main landing page banner text and images.</p>
                  </div>
                  <label className={`live-toggle ${hero.enabled ? "on" : ""}`}>
                    <input type="checkbox" checked={Boolean(hero.enabled)} disabled={demo} onChange={setHero("enabled")} />
                    <i />
                    <em>Enabled</em>
                  </label>
                </header>

                <div className="ss-form">
                  <Field label="Hero Title">
                    <Input value={hero.title || ""} readOnly={demo} disabled={demo} onChange={setHero("title")} />
                  </Field>
                  <Field label="Hero Title (Second Line)" hint="The gradient text on the second line of the hero heading.">
                    <Input placeholder="e.g. Management Platform" value={hero.titleSecond || ""} readOnly={demo} disabled={demo} onChange={setHero("titleSecond")} />
                  </Field>
                  <Field label="Hero Subtitle">
                    <textarea className="input textarea" rows="3" value={hero.subtitle || ""} readOnly={demo} disabled={demo} onChange={setHero("subtitle")} />
                  </Field>
                  <Field label="Badge Text">
                    <Input value={hero.badge || ""} readOnly={demo} disabled={demo} onChange={setHero("badge")} />
                  </Field>
                  <Field label="Custom Hero Showcase / Dashboard Image" hint="Upload your custom dashboard image to display in the hero section. Leave empty to use the dynamic glassmorphic mock.">
                    <div className={`file-picker ${demo ? "is-disabled" : ""}`} onClick={() => !demo && fileRef.current?.click()}>
                      <span className="file-picker-btn">Choose File</span>
                      <em>{hero.imageName || "No file chosen"}</em>
                      <input ref={fileRef} type="file" accept="image/*" hidden disabled={demo} onChange={(e) => pickImage(e.target.files[0])} />
                    </div>
                  </Field>

                  <div className="ss-stats-block">
                    <h3>Custom Hero Stats Cards</h3>
                    <div className="ss-stats-grid">
                      {stats.map((stat, index) => (
                        <div key={index} className="ss-stat-pair">
                          <span className="field-label">Stat {index + 1} (Number & Label)</span>
                          <div>
                            <Input value={stat.value || ""} readOnly={demo} disabled={demo} onChange={setStat(index, "value")} />
                            <Input value={stat.label || ""} readOnly={demo} disabled={demo} onChange={setStat(index, "label")} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {cmsNav === "visibility" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="sparkles" size={16} /> Section Visibility</h2>
                    <p>Enable or disable landing page sections.</p>
                  </div>
                </header>
                <div className="ss-toggle-list">
                  {[
                    ["features", "Features"],
                    ["pricing", "Pricing"],
                    ["testimonials", "Testimonials"],
                    ["faq", "FAQ"],
                    ["blog", "Blog"],
                    ["contact", "Contact"],
                  ].map(([key, label]) => (
                    <label key={key} className={`ss-toggle-row ${sections[key] ? "on" : ""}`}>
                      <span>{label}</span>
                      <span className={`live-toggle ${sections[key] ? "on" : ""}`}>
                        <input type="checkbox" checked={Boolean(sections[key])} disabled={demo} onChange={setPath("visibility", key)} />
                        <i />
                      </span>
                    </label>
                  ))}
                </div>
              </section>
            )}

            {cmsNav === "cta" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="phone" size={16} /> CTA & Mobile Apps</h2>
                    <p>Bottom call-to-action and store links.</p>
                  </div>
                </header>
                <div className="ss-form">
                  <Field label="CTA Title"><Input value={cta.title || ""} readOnly={demo} disabled={demo} onChange={setPath("cta", "title")} /></Field>
                  <Field label="CTA Subtitle"><Input value={cta.subtitle || ""} readOnly={demo} disabled={demo} onChange={setPath("cta", "subtitle")} /></Field>
                  <Field label="Button text"><Input value={cta.button || ""} readOnly={demo} disabled={demo} onChange={setPath("cta", "button")} /></Field>
                  <Field label="Play Store URL"><Input value={cta.playStore || ""} readOnly={demo} disabled={demo} onChange={setPath("cta", "playStore")} /></Field>
                  <Field label="App Store URL"><Input value={cta.appStore || ""} readOnly={demo} disabled={demo} onChange={setPath("cta", "appStore")} /></Field>
                </div>
              </section>
            )}

            {cmsNav === "legal" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="shield" size={16} /> Legal Pages</h2>
                    <p>Privacy, terms, and policy copy shown on the public site.</p>
                  </div>
                </header>
                <div className="ss-form">
                  <Field label="Privacy Policy"><textarea className="input textarea" rows="5" value={legal.privacy || ""} readOnly={demo} disabled={demo} onChange={setPath("legal", "privacy")} /></Field>
                  <Field label="Terms of Service"><textarea className="input textarea" rows="5" value={legal.terms || ""} readOnly={demo} disabled={demo} onChange={setPath("legal", "terms")} /></Field>
                  <Field label="Cookie Policy"><textarea className="input textarea" rows="4" value={legal.cookies || ""} readOnly={demo} disabled={demo} onChange={setPath("legal", "cookies")} /></Field>
                </div>
              </section>
            )}

            {cmsNav === "privacy" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="lock" size={16} /> Privacy & Consent</h2>
                    <p>Cookie banner and GDPR consent popup.</p>
                  </div>
                </header>
                <div className="ss-form">
                  <label className={`ss-toggle-row ${privacy.cookieBanner ? "on" : ""}`}>
                    <span>Cookie banner</span>
                    <span className={`live-toggle ${privacy.cookieBanner ? "on" : ""}`}>
                      <input type="checkbox" checked={Boolean(privacy.cookieBanner)} disabled={demo} onChange={setPath("privacy", "cookieBanner")} />
                      <i />
                    </span>
                  </label>
                  <label className={`ss-toggle-row ${privacy.gdprPopup ? "on" : ""}`}>
                    <span>GDPR popup</span>
                    <span className={`live-toggle ${privacy.gdprPopup ? "on" : ""}`}>
                      <input type="checkbox" checked={Boolean(privacy.gdprPopup)} disabled={demo} onChange={setPath("privacy", "gdprPopup")} />
                      <i />
                    </span>
                  </label>
                  <Field label="Consent message">
                    <textarea className="input textarea" rows="3" value={privacy.message || ""} readOnly={demo} disabled={demo} onChange={setPath("privacy", "message")} />
                  </Field>
                </div>
              </section>
            )}

            {cmsNav === "social" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="link" size={16} /> Social Links</h2>
                    <p>Footer social handles.</p>
                  </div>
                </header>
                <div className="ss-form ss-form-2">
                  <Field label="Facebook"><Input value={social.facebook || ""} readOnly={demo} disabled={demo} onChange={setPath("social", "facebook")} /></Field>
                  <Field label="Instagram"><Input value={social.instagram || ""} readOnly={demo} disabled={demo} onChange={setPath("social", "instagram")} /></Field>
                  <Field label="X / Twitter"><Input value={social.twitter || ""} readOnly={demo} disabled={demo} onChange={setPath("social", "twitter")} /></Field>
                  <Field label="LinkedIn"><Input value={social.linkedin || ""} readOnly={demo} disabled={demo} onChange={setPath("social", "linkedin")} /></Field>
                  <Field label="YouTube"><Input value={social.youtube || ""} readOnly={demo} disabled={demo} onChange={setPath("social", "youtube")} /></Field>
                </div>
              </section>
            )}

            {cmsNav === "shortcuts" && (
              <section className="ss-panel">
                <header className="ss-panel-head">
                  <div>
                    <h2><Icon name="layout" size={16} /> CMS Shortcuts</h2>
                    <p>Jump to features, FAQs, and testimonials.</p>
                  </div>
                </header>
                <div className="ss-shortcut-grid">
                  {shortcuts.map((item) => (
                    <article key={item.key}>
                      <span><Icon name={item.icon} size={16} /></span>
                      <strong>{item.label}</strong>
                      <p>{item.count} entries</p>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {!demo && tab === "cms" && (
        <div className="ss-save">
          <Button icon="check" onClick={save}>Save changes</Button>
        </div>
      )}
    </div>
  );
}
