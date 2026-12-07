// config.js — Supabase 連線設定
// 這兩個值可以公開放在網頁裡（publishable key 權限很低，資料安全由資料庫的 RLS 規則把關）。
// 絕對不要把 sb_secret_ 開頭的金鑰或 service_role 金鑰放進任何檔案。
const SUPABASE_URL = 'https://mzjptkdmdkktxzexfbth.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dKogqW-fxwiMbHDgGhi3sg_ewxtiMSL';
const SITE_URL = 'https://weihsuan2025.github.io/ntue-ratepro/';

// 是否從驗證信的連結回來（要在建立 client 前判斷，因為 client 會把網址上的 token 清掉）
window.cameFromEmailLink = /access_token|type=signup|type=invite|type=magiclink/.test(location.hash);

window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
