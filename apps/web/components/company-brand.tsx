"use client";
import { useEffect, useState } from "react";

type Brand = { name?: string | null; websiteTitle?: string | null; logoUrl?: string | null; primaryColor?: string | null };
const DEFAULT_COLOR = "#2563EB";
export default function CompanyBrand() {
  const [brand, setBrand] = useState<Brand | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch("/api/company/branding", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(async r => r.ok ? await r.json() : null)
      .then(data => { if (active && data && typeof data === "object") setBrand(data); })
      .catch(() => {});
    return () => { active = false; controller.abort(); };
  }, []);
  const title = brand?.websiteTitle?.trim() || brand?.name?.trim() || "ContractorOS";
  const primary = /^#[0-9a-fA-F]{6}$/.test(brand?.primaryColor || "") ? brand!.primaryColor! : DEFAULT_COLOR;
  const logo = brand?.logoUrl && /^https:\/\//i.test(brand.logoUrl) ? brand.logoUrl : null;
  useEffect(() => {
    document.title = `${title} | Workspace`;
    document.documentElement.style.setProperty("--tenant-primary", primary);
    return () => { document.documentElement.style.removeProperty("--tenant-primary"); };
  }, [title, primary]);
  return <span style={{display:"inline-flex",alignItems:"center",gap:8,minWidth:0,maxWidth:"100%"}}>
    {logo ? <img src={logo} alt="Company logo" referrerPolicy="no-referrer" style={{width:26,height:26,objectFit:"contain",borderRadius:5,flexShrink:0}} onError={e=>{e.currentTarget.style.display="none";}} /> : null}
    <span style={{overflowWrap:"anywhere"}}>{title}</span>
  </span>;
}
