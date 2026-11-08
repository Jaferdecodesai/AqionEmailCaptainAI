export const GMAIL_SCOPE_EXPLANATION =
  "EmailCaptain asks Google for the gmail.modify permission. Google's permission includes the ability to read, change, and send mail. EmailCaptain uses it to read headers, move junk to Trash, apply a label you confirm, and save a draft in your Gmail Drafts folder. EmailCaptain has no send action. You review and send the draft yourself in Gmail. Google's screen can still say the app can send mail, because Google does not offer a drafts-only permission.";

export const OUTLOOK_SCOPE_EXPLANATION =
  "EmailCaptain asks Microsoft for Mail.ReadWrite, plus offline access and your account address. Mail.ReadWrite can change mail and create drafts. EmailCaptain does not request Mail.Send. EmailCaptain saves a draft in your Outlook Drafts folder. You review and send it yourself in Outlook. If this is a work or school mailbox, your organization may have to approve the app for your tenant. EmailCaptain does not claim that approval has already been granted.";

export const BODY_PROCESSING_CONSENT =
  "EmailCaptain can show headers without reading message content. If you allow content processing, EmailCaptain reads the message in memory, may send draft text to your email provider so it can be stored in Drafts, and then discards the content. EmailCaptain does not store the message body or attachments. You can refuse and keep using headers only.";

export const UNSAVED_DRAFT_WARNING =
  "This draft is only on this screen until EmailCaptain saves it in your email provider. Leaving now discards it here. EmailCaptain does not keep a copy.";

export const CHARGING_BANNER =
  "AED 50 for one mailbox. AED 100 for three mailboxes. Billing period: unconfirmed. Charging is off.";

export const HOSTINGER_DEFERRED_COPY = "Hostinger is not available in this release.";

export const OAUTH_UNCONFIGURED_COPY = "Provider connection is not configured.";

export const ASSISTANCE_OFF_COPY = "Assistance is off.";

export const ADMIN_CONSENT_COPY =
  "Your organization has not approved EmailCaptain for this mailbox. Approval is your organization's decision. EmailCaptain does not treat this as approval for every organization.";

export const SIGN_IN_UNCONFIGURED_COPY = "Sign-in is not configured.";
