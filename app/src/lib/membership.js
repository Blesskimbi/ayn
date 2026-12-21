/**
 * How a membership is described, in one place.
 *
 * Three surfaces need to say the same thing about the same row: the member's
 * dashboard, the registration page and the admin table. When each worked it
 * out for itself they drifted, and "approved" on one screen meant something
 * different from "approved" on another.
 *
 * The rule the database enforces, and the only one that matters:
 *
 *   an official AYN member is status 'approved' AND payment_status 'verified'
 *
 * Either one alone is not membership. A free account is not a membership row
 * at all, and neither is a part-paid one: 'part_paid' means the team has
 * confirmed an instalment but the fee is not settled yet.
 */

/** Tones map onto the existing .status-chip--ok / --wait / --bad styles. */
const OK = 'ok';
const WAIT = 'wait';
const BAD = 'bad';

/**
 * The single state a membership row is in, from the member's point of view.
 * `row` is null when the account has not registered for membership at all.
 */
export function membershipState(row) {
  if (!row) {
    return {
      key: 'none',
      label: 'Not a registered member',
      tone: WAIT,
      detail:
        'You have a free AYN account and the general community. Official membership is a '
        + 'separate step and carries a one-off registration fee.',
      isPaid: false,
      canPay: false,
    };
  }

  if (row.status === 'suspended') {
    return {
      key: 'suspended',
      label: 'Membership suspended',
      tone: BAD,
      detail: row.review_note || 'Your membership has been withdrawn. Contact the membership team.',
      isPaid: false,
      canPay: false,
    };
  }

  if (row.status === 'rejected') {
    return {
      key: 'rejected',
      label: 'Membership not approved',
      tone: BAD,
      detail: row.review_note || 'The membership team did not approve this registration.',
      isPaid: false,
      canPay: false,
    };
  }

  switch (row.payment_status) {
    case 'verified':
      // Approved and paid is the only combination that means member. A
      // verified payment on a membership that is not approved is possible
      // only if someone un-approved it afterwards, so say so plainly rather
      // than showing a badge that overstates it.
      return row.status === 'approved'
        ? {
          key: 'member',
          label: 'Registered Member',
          tone: OK,
          detail: 'Your registration fee is confirmed. You are an official AYN member.',
          isPaid: true,
          canPay: false,
        }
        : {
          key: 'paid-unapproved',
          label: 'Fee paid, membership under review',
          tone: WAIT,
          detail: 'Your payment is confirmed. The membership team is finishing its review.',
          isPaid: false,
          canPay: false,
        };

    case 'part_paid':
      // An instalment has arrived and been confirmed, but the fee is not
      // settled, so this is not membership yet. canPay is true because the
      // next instalment is declared through the same payment step.
      return {
        key: 'part-paid',
        label: 'Part paid, one instalment to go',
        tone: WAIT,
        detail:
          row.payment_note
          || 'Your first instalment is confirmed. Pay the balance and submit the reference to '
            + 'complete your membership.',
        isPaid: false,
        canPay: true,
      };

    case 'submitted':
      return {
        key: 'checking',
        label: 'Payment being checked',
        tone: WAIT,
        detail:
          'The membership team is matching your transaction reference. This is usually done '
          + 'within a few working days.',
        isPaid: false,
        canPay: false,
      };

    case 'rejected':
      return {
        key: 'payment-rejected',
        label: 'Payment could not be matched',
        tone: BAD,
        detail:
          row.payment_note
          || 'The team could not match your reference to a payment. Check it and submit again.',
        isPaid: false,
        canPay: true,
      };

    default:
      return {
        key: 'unpaid',
        label: 'Registration started, fee not paid',
        tone: WAIT,
        detail: 'Your details are saved. Pay the registration fee to complete your membership.',
        isPaid: false,
        canPay: true,
      };
  }
}

/** Payment on its own, for the admin table where the two are shown apart. */
export function paymentState(row) {
  const map = {
    verified: { label: 'Paid', tone: OK },
    part_paid: { label: 'Part paid', tone: WAIT },
    submitted: { label: 'Awaiting check', tone: WAIT },
    rejected: { label: 'Payment rejected', tone: BAD },
    unpaid: { label: 'Unpaid', tone: WAIT },
  };
  return map[row?.payment_status] ?? map.unpaid;
}

/** Volunteer standing, which is separate from, and gated on, membership. */
export function volunteerState(row) {
  if (!row) {
    return { key: 'none', label: 'Not volunteering', tone: WAIT };
  }
  const map = {
    approved: { key: 'approved', label: 'Approved ambassador', tone: OK },
    pending: { key: 'pending', label: 'Interest registered, under review', tone: WAIT },
    rejected: { key: 'rejected', label: 'Not approved', tone: BAD },
    suspended: { key: 'suspended', label: 'Withdrawn', tone: BAD },
  };
  return map[row.status] ?? map.pending;
}
