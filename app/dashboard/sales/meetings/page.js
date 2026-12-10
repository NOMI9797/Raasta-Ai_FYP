"use client";

import { CalendarCheck } from "lucide-react";
import SalesPageShell from "@/components/sales/SalesPageShell";
import MeetingsBoard from "@/components/sales/meetings/MeetingsBoard";

// Meetings from every campaign (each campaign also has its own in its Meetings tab)
export default function MeetingsPage() {
  return (
    <SalesPageShell
      title="Meetings"
      icon={CalendarCheck}
      bare
      activeSection="sales-meetings"
      summary="Calls leads agreed to, from every campaign: times offered, booked meetings and how they went."
    >
      <MeetingsBoard />
    </SalesPageShell>
  );
}
