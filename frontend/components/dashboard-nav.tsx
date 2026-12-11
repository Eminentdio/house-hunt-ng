"use client";

import { Building2, Calendar, CreditCard, Heart, Home, LayoutGrid, Shield, Tags, User } from "lucide-react";
import type { NavItem } from "@/components/dashboard-frame";

export const tenantNav: NavItem[] = [
  { href: "/tenant", label: "Overview", icon: <Home className="h-4 w-4" /> },
  { href: "/tenant?tab=saved", label: "Saved homes", icon: <Heart className="h-4 w-4" /> },
  { href: "/tenant?tab=inspections", label: "Inspections", icon: <Calendar className="h-4 w-4" /> },
  { href: "/tenant?tab=payments", label: "Payments", icon: <CreditCard className="h-4 w-4" /> },
];

export const landlordNav: NavItem[] = [
  {
    href: "/landlord",
    label: "My listings",
    icon: <Building2 className="h-4 w-4" />,
    activeWhen: (pathname, tab) => (pathname === "/landlord" && tab === "") || pathname.startsWith("/landlord/houses"),
  },
  { href: "/landlord?tab=profile", label: "Profile", icon: <User className="h-4 w-4" /> },
  { href: "/landlord?tab=inspections", label: "Inspections", icon: <Calendar className="h-4 w-4" /> },
  { href: "/landlord?tab=payments", label: "Payments", icon: <CreditCard className="h-4 w-4" /> },
  { href: "/landlord?tab=wallet", label: "Wallet", icon: <CreditCard className="h-4 w-4" /> },
];

export const adminNav: NavItem[] = [
  { href: "/admin", label: "Listings", icon: <LayoutGrid className="h-4 w-4" /> },
  { href: "/admin?tab=landlords", label: "Landlords", icon: <Shield className="h-4 w-4" /> },
  { href: "/admin?tab=categories", label: "Categories", icon: <Tags className="h-4 w-4" /> },
  { href: "/admin?tab=payments", label: "Payments", icon: <CreditCard className="h-4 w-4" /> },
  { href: "/admin?tab=withdrawals", label: "Withdrawals", icon: <CreditCard className="h-4 w-4" /> },
];
