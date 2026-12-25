import React from 'react';
const themes:Record<string,{background:string;color:string;border:string;shadow:string}>={
 BASIC:{background:'linear-gradient(120deg,#875024,#B87333,#945522)',color:'#fff',border:'#D6A171',shadow:'none'},
 PRO:{background:'linear-gradient(120deg,#991B1B,#DC2626,#B91C1C)',color:'#fff',border:'#F87171',shadow:'none'},
 ENTERPRISE:{background:'linear-gradient(115deg,#8B6914,#D4AF37,#FFE08A,#B8860B)',color:'#17263D',border:'#F5D36A',shadow:'0 0 0 1px rgba(212,175,55,.15)'},
 TRIAL:{background:'#64748B',color:'#fff',border:'#94A3B8',shadow:'none'}
};
export default function SubscriptionPlanBadge({plan,compact=false}:{plan:string|null|undefined;compact?:boolean}){
 const key=String(plan||'TRIAL').toUpperCase();const t=themes[key]||themes.TRIAL;
 return <span className={'cos-plan-badge '+(key==='ENTERPRISE'?'cos-plan-enterprise':'')} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',padding:compact?'3px 8px':'5px 11px',borderRadius:'7px',border:'1px solid '+t.border,background:t.background,color:t.color,boxShadow:t.shadow,fontSize:compact?'10px':'12px',fontWeight:800,letterSpacing:'.045em',lineHeight:1.4,verticalAlign:'middle',position:'relative',overflow:'hidden',isolation:'isolate'}}><span style={{position:'relative',zIndex:1}}>{key}</span><style>{`@keyframes cos-gold-sheen{0%,75%,100%{transform:translateX(-180%) skewX(-20deg)}85%{transform:translateX(350%) skewX(-20deg)}}.cos-plan-enterprise::before{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);animation:cos-gold-sheen 8s ease-in-out infinite;pointer-events:none}@media(prefers-reduced-motion:reduce){.cos-plan-enterprise::before{animation:none;display:none}}`}</style></span>;
}
