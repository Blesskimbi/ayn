import { MessageCircle, ArrowRight } from 'lucide-react';
import { site } from '../data/content.js';

/**
 * WhatsApp community link.
 *
 * `site.whatsappUrl` is a placeholder until AYN supplies the real invite. When
 * it is still the placeholder the button renders disabled rather than sending
 * people to a dead link.
 */
export function WhatsAppCta() {
  const url = site.whatsappUrl;
  const ready = Boolean(url) && !url.includes('REPLACE_ME');

  return (
    <section className="wa">
      <div className="container wa__inner">
        <span className="wa__icon">
          <MessageCircle size={30} strokeWidth={1.75} />
        </span>
        <div className="wa__copy">
          <h2>Join our community on WhatsApp</h2>
          <p>
            Cohort announcements, reading discussions and session reminders happen in the group.
            It’s the fastest way to hear what’s next.
          </p>
        </div>

        {ready ? (
          <a className="btn btn--whatsapp" href={url} target="_blank" rel="noreferrer noopener">
            <MessageCircle size={18} /> Join the group <ArrowRight size={16} />
          </a>
        ) : (
          <span className="btn btn--whatsapp is-disabled" title="Invite link not configured yet">
            <MessageCircle size={18} /> Link coming soon
          </span>
        )}
      </div>
    </section>
  );
}
