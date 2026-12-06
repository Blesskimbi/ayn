import { ArrowRight } from 'lucide-react';
import { site } from '../data/content.js';

export function WhatsAppCta() {
  const url = site.whatsappUrl;
  const ready = Boolean(url) && !url.includes('REPLACE_ME');

  return (
    <section className="wa">
      <div className="container wa__inner">
        <span className="wa__icon">
          <img src="/img/whatsapp-logo.svg" alt="WhatsApp" width="40" height="40" />
        </span>
        <div className="wa__copy">
          <h2>Join our community on WhatsApp</h2>
          <p>
            Cohort announcements, reading discussions and session reminders happen in the group.
            It's the fastest way to hear what's next.
          </p>
        </div>

        {ready ? (
          <a className="btn btn--whatsapp" href={url} target="_blank" rel="noreferrer noopener">
            <img src="/img/whatsapp-logo.svg" alt="" width="18" height="18" style={{ filter: 'brightness(0) saturate(100%) invert(27%) sepia(51%) saturate(500%) hue-rotate(100deg)' }} />
            Join the group <ArrowRight size={16} />
          </a>
        ) : (
          <span className="btn btn--whatsapp is-disabled" title="Invite link not configured yet">
            Link coming soon
          </span>
        )}
      </div>
    </section>
  );
}
