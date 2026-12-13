import React, { useState } from 'react';
import { Cloud, CloudOff, LogOut, RefreshCw, X } from 'lucide-react';
import { User } from '@supabase/supabase-js';
import {
  clearLocalSupabaseConfig,
  getSupabaseClient,
  getSupabaseConfig,
  saveLocalSupabaseConfig
} from '../lib/supabase';

interface CloudSyncModalProps {
  open: boolean;
  user: User | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncError: string | null;
  lastSyncedAt: string | null;
  onClose: () => void;
  onAuthChanged: () => Promise<void>;
  onManualSync: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  onClose,
  onAuthChanged,
  onManualSync,
  onNotify
}) => {
  const cfg = getSupabaseConfig();
  const [urlInput, setUrlInput] = useState(cfg.url);
  const [keyInput, setKeyInput] = useState(cfg.anonKey);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const configured = cfg.source !== 'none';

  const handleSaveConfig = () => {
    if (!urlInput.trim().startsWith('https://') || !keyInput.trim()) {
      setErrorMsg('請填寫正確的 Supabase Project URL（https://...）與 Public Anon Key');
      return;
    }
    saveLocalSupabaseConfig(urlInput, keyInput);
    setErrorMsg(null);
    onNotify('已儲存本機 Supabase 連線設定！');
    onAuthChanged();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (authMode === 'signup') {
        const { error } = await client.auth.signUp({ email: email.trim(), password });
        if (error) setErrorMsg(error.message);
        else {
          onNotify('註冊成功！若專案有開啟信箱驗證，請收信後登入；否則已自動登入。');
          await onAuthChanged();
        }
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setErrorMsg(error.message);
        else {
          onNotify('已登入雲端帳號，正在同步最新進度...');
          await onAuthChanged();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    await onAuthChanged();
    onNotify('已登出雲端帳號（目前資料仍保留在本機瀏覽器）');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {user ? (
              <Cloud className="w-4 h-4 text-[var(--success)]" />
            ) : (
              <CloudOff className="w-4 h-4 text-[var(--muted)]" />
            )}
            <h3 className="text-sm font-semibold">跨裝置雲端同步（Supabase 免費層）</h3>
          </div>
          <button onClick={onClose} className="p-1 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--muted)] leading-relaxed">
          登入同一個免費 Supabase 帳號後，<strong>iPhone、iPad、公務電腦</strong>會採用<strong>「智慧合併同步」</strong>——就算某台裝置忘記登入先匯入了新章節，登入時也會自動與雲端合併保留所有卡片與進度，不會蓋掉舊資料。
        </p>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--error)] text-xs text-[var(--error)]">
            {errorMsg}
          </div>
        )}

        {!configured ? (
          <div className="space-y-3 p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
            <div className="text-xs font-semibold">步驟 1：填入你的免費 Supabase 連線資訊</div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">Project URL</label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://xxxxxxxx.supabase.co"
                className="w-full px-3 py-2 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">Anon Public Key</label>
              <input
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-mono"
              />
            </div>
            <button
              onClick={handleSaveConfig}
              className="w-full py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
            >
              儲存連線設定
            </button>
            <p className="text-xs text-[var(--muted)]">
              💡 建議直接把這兩項填在 Vercel 的 Environment Variables（<code>VITE_SUPABASE_URL</code>、<code>VITE_SUPABASE_ANON_KEY</code>），這樣每台裝置打開網址就會自動連線，不用手動貼！
            </p>
          </div>
        ) : user ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
              <div className="text-xs text-[var(--muted)]">目前登入帳號</div>
              <div className="text-sm font-semibold">{user.email}</div>
              <div className="text-xs text-[var(--muted)]">
                狀態：
                <strong
                  className={
                    syncStatus === 'error'
                      ? 'text-[var(--error)]'
                      : syncStatus === 'synced'
                        ? 'text-[var(--success)]'
                        : ''
                  }
                >
                  {syncStatus === 'syncing'
                    ? '同步中...'
                    : syncStatus === 'synced'
                      ? '已與雲端同步'
                      : syncStatus === 'error'
                        ? '同步失敗（請檢查 SQL 建表）'
                        : '待命'}
                </strong>
                {lastSyncedAt && `（${new Date(lastSyncedAt).toLocaleTimeString()}）`}
              </div>
              {syncStatus === 'error' && syncError && (
                <div className="text-xs font-mono text-[var(--error)] pt-1 break-all">
                  詳細原因：{syncError}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onManualSync}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                立即雙向同步
              </button>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> 登出
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  authMode === 'signin'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'bg-[var(--surface)] text-[var(--muted)]'
                }`}
              >
                登入帳號
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'bg-[var(--surface)] text-[var(--muted)]'
                }`}
              >
                首次註冊
              </button>
            </div>

            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">密碼（至少 6 碼）</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium disabled:opacity-60 cursor-pointer"
            >
              {busy ? '處理中...' : authMode === 'signin' ? '登入並開始雲端同步' : '建立個人同步帳號'}
            </button>

            {cfg.source === 'local' && (
              <button
                type="button"
                onClick={() => {
                  clearLocalSupabaseConfig();
                  onAuthChanged();
                }}
                className="w-full text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
              >
                重新設定 Supabase URL / Key
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
