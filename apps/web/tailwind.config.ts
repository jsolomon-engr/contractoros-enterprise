import type { Config } from 'tailwindcss';
export default {content:['./app/**/*.{ts,tsx}','./components/**/*.{ts,tsx}'],theme:{extend:{colors:{navy:{950:'#0b1427',900:'#101e36',800:'#193051'},brand:{500:'#3977ee',600:'#225ed5'}},fontFamily:{sans:['Inter','Segoe UI','sans-serif']}}},plugins:[]} satisfies Config;
