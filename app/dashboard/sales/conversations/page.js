"use client";

import { Suspense } from "react";
import { MessagesSquare } from "lucide-react";
import SalesPageShell, { PageSpinner } from "@/components/sales/SalesPageShell";
import ConversationsInbox from "@/components/sales/conversations/ConversationsInbox";

// Inbox: replies from every campaign in one place (each campaign also has them in its Conversations tab)
export default function InboxPage() {
  return (
    <SalesPageShell
      title="Inbox"
      icon={MessagesSquare}
      bare
      activeSection="sales-inbox"
      summary="Replies from every campaign. The agent answers questions from your knowledge base, offers meeting times and follows up."
    >
      <Suspense fallback={<PageSpinner />}>
        <ConversationsInbox />
      </Suspense>
    </SalesPageShell>
  );
}
