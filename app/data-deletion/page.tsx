import type { Metadata } from "next";
import { Contact, LegalPage } from "@/components/legal/legal-page";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Data deletion" };

export default function DataDeletionPage() {
  return (
    <LegalPage title="How to delete your data">
      <p>{APP_NAME} stores the details of the accounts connected to it (ID, name, username, profile picture and an encrypted access key) and the history of posts it published. Any of these three ways removes them.</p>

      <h2>1. Disconnect the account in {APP_NAME}</h2>
      <p>Signed-in team members: open <b>Accounts</b>, choose the account and press <b>Disconnect</b>. Its access keys are erased at once, and any scheduled posts to it are cancelled. {APP_NAME} can no longer post to it or read from it.</p>

      <h2>2. Remove {APP_NAME} from the platform</h2>
      <ul>
        <li><b>Facebook:</b> Settings &amp; privacy → Settings → <b>Business integrations</b> (or <b>Apps and websites</b>) → select the app → <b>Remove</b>.</li>
        <li><b>Instagram:</b> Settings → <b>Website permissions</b> → <b>Apps and websites</b> → select the app → <b>Remove</b>.</li>
        <li><b>YouTube (Google):</b> myaccount.google.com/permissions → select the app → <b>Remove access</b>.</li>
        <li><b>LinkedIn:</b> Settings → Data privacy → <b>Permitted services</b> → select the app → <b>Remove</b>.</li>
      </ul>
      <p>This stops the access key working immediately, even before {APP_NAME} erases it.</p>

      <h2>3. Ask us to delete everything</h2>
      <p>To have every record of your account deleted, including post history and any stored videos, send <Contact /> with the account&apos;s name. We delete it within 30 days and confirm when it is done. Posts already published stay on the platform; delete them there if you want them gone.</p>
    </LegalPage>
  );
}
