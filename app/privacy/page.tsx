import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/legal/legal-page";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>{APP_NAME} is a private publishing tool run by PropShort. It posts PropShort&apos;s own videos to PropShort&apos;s own Facebook Pages, Instagram accounts, YouTube channels and LinkedIn profiles, after a person approves each one. It is not offered to the public. This page explains what it stores and why.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Sign-in details</b> for the people who use the tool: an email address and a password, handled by our sign-in provider.</li>
        <li><b>Connected accounts.</b> When an account is connected, we store its ID, name, username and profile picture, and the access key the platform gives us. Access keys are encrypted before they are stored and are never shown in a browser.</li>
        <li><b>Content we publish:</b> videos, thumbnails, captions and post text, the time each post should go out, and the result the platform returns (such as the post&apos;s ID or an error).</li>
        <li><b>Post results:</b> counts such as views, reach, likes and comments for posts published through the tool.</li>
      </ul>
      <p>We do not collect the personal data of people who follow, view or comment on our accounts, and we do not read private messages.</p>

      <h2>How we use it</h2>
      <p>Only to publish the content we approve to our own accounts, and to show how those posts performed. We do not sell data, use it for advertising, or build profiles of anyone.</p>

      <h2>Who we share it with</h2>
      <ul>
        <li>The platform a post is sent to (Facebook, Instagram, YouTube or LinkedIn) receives that post.</li>
        <li>Service providers that run the tool for us store the data on our behalf: Vercel (hosting), Supabase (database and sign-in) and Backblaze B2 (video storage).</li>
      </ul>
      <p>Nothing else is shared, unless the law requires it.</p>

      <h2>How long we keep it</h2>
      <p>Access keys are kept until the account is disconnected, which erases them at once. Videos and thumbnails are kept in private storage until they are deleted; the tool is set up to remove them two weeks after a video is finished with. Post history is kept so we can see what was published, until we delete it or are asked to.</p>

      <h2>Security</h2>
      <p>Access keys are encrypted (AES-256-GCM). Video storage is private and files are shared with a platform only through short-lived signed links when a post goes out. Only approved team members can sign in.</p>

      <h2>Your choices</h2>
      <p>To remove a connected account&apos;s data, or to ask what we hold, follow the steps on the <Link className="font-semibold underline" href="/data-deletion">data deletion page</Link>, or send <Contact />.</p>

      <h2>Children</h2>
      <p>The tool is for PropShort&apos;s team only and is not meant for anyone under 18.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we will update this page and its date.</p>
    </LegalPage>
  );
}
