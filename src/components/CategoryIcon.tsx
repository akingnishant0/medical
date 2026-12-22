"use client";

import { Pill, Hospital, Ambulance } from "lucide-react";
import type { BusinessCategory } from "@/data/marketplace";

const ICON_MAP = {
  Pill,
  Hospital,
  Ambulance,
};

export function CategoryIcon({
  name,
  className = "w-5 h-5",
}: {
  name: BusinessCategory["iconName"];
  className?: string;
}) {
  const Icon = ICON_MAP[name] || Pill;
  return <Icon className={className} strokeWidth={2.1} />;
}
