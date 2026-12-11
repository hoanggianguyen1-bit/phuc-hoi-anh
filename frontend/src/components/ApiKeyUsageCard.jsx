import React, { useState, useEffect } from 'react';

const STATUS_META = {
  ok: {
    label: 'Sẵn sàng tạo ảnh',
    dot: 'bg-emerald-400',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  free_tier_blocked: {
    label: 'Free Tier (limit: 0 ảnh)',
    dot: 'bg-amber-400 animate-pulse',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  rate_limited: {
    label: 'Hết Quota tạm thời',
    dot: 'bg-rose-400 animate-pulse',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  },
  invalid: {
    label: 'Key không hợp lệ',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  },
  missing: {
    label: 'Chưa có API Key',
    dot: 'bg-amber-400 animate-pulse',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  unknown: {
    label: 'Chưa kiểm tra',
    dot: 'bg-zinc-400',
    badge: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
};

function formatCompactNumber(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function maskKey(key) {
  if (!key) return '';
  const k = key.trim();
  return k.length > 12 ? `${k.slice(0, 6)}...${k.slice(-4)}` : `${k.slice(0, 3)}***`;
}

export default function ApiKeyUsageCard({
  clientConfig,
  savedKeys,
  usage,
  isCheckingKey,
  checkResult,
  expanded,
  setExpanded,
  onApplyKey,
  onUseServerKey,
  onRemoveSavedKey,
  onCheckKey,
  onUpdateDailyLimit,
}) {
  const [keyInput, setKeyInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [showKeyText, setShowKeyText] = useState(false);
  const [limitDraft, setLimitDraft] = useState(String(usage?.dailyLimitHint || 50));
  const [countdownSec, setCountdownSec] = useState(0);

  useEffect(() => {
    if (usage?.dailyLimitHint) {
      setLimitDraft(String(usage.dailyLimitHint));
    }
  }, [usage?.dailyLimitHint]);

  // Đếm ngược thời gian mở lại nếu key dính 429 retryAfter
  useEffect(() => {
    if (!usage?.retryAfter) {
      setCountdownSec(0);
      return;
    }
    const updateCountdown = () => {
      const diff = Math.max(0, Math.ceil((new Date(usage.retryAfter).getTime() - Date.now()) / 1000));
      setCountdownSec(diff);
    };
    updateCountdown();
    const t = setInterval(updateCountdown, 1000);
    return () => clearInterval(t);
  }, [usage?.retryAfter]);

  const statusKey = usage?.quotaStatus || (clientConfig.apiKey ? 'unknown' : 'unknown');
  const dailyLimit = Math.max(1, Number(usage?.dailyLimitHint) || 50);
  const todayImages = Number(usage?.todayImageRequests) || 0;
  const pct = Math.min(100, Math.round((todayImages / dailyLimit) * 100));
  const nearLimit = pct >= 80 && pct < 100;
  const overLimit = pct >= 100;

  let effectiveMeta = STATUS_META[statusKey] || STATUS_META.unknown;
  if (statusKey === 'ok' && overLimit) {
    effectiveMeta = {
      label: 'Đạt mốc cảnh báo ngày',
      dot: 'bg-rose-400 animate-pulse',
      badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    };
  } else if (statusKey === 'ok' && nearLimit) {
    effectiveMeta = {
      label: `Sắp hết hạn mức (${pct}%)`,
      dot: 'bg-amber-400',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    };
  }

  const barColor =
    statusKey === 'rate_limited' || statusKey === 'invalid' || overLimit
      ? 'bg-rose-500'
      : statusKey === 'free_tier_blocked' || nearLimit
      ? 'bg-amber-400'
      : 'bg-emerald-400';

  const costUsd = Number(usage?.estimatedCostUsd) || 0;
  const costVnd = Math.round(costUsd * 25500);

  const handleSubmitNewKey = (e) => {
    e.preventDefault();
    const cleaned = keyInput.trim();
    if (!cleaned) return;
    onApplyKey(cleaned, labelInput.trim());
    setKeyInput('');
    setLabelInput('');
  };

  const handleSaveLimit = () => {
    const val = Number(limitDraft);
    if (Number.isFinite(val) && val >= 1) {
      onUpdateDailyLimit(Math.round(val));
    }
  };

  const formatCountdown = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}p ${s}s` : `${s}s`;
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 pt-3">
      <div className="rounded-xl bg-zinc-900/80 border border-zinc-800 overflow-hidden">
        {/* Thanh tóm tắt luôn hiển thị: Trạng thái Key + Thanh Usage + Nút Đổi Key nhanh */}
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${effectiveMeta.badge}`}
            >
              <span className={`w-2 h-2 rounded-full ${effectiveMeta.dot}`} />
              {effectiveMeta.label}
              {countdownSec > 0 ? ` (${formatCountdown(countdownSec)})` : ''}
            </span>

            <span className="text-xs text-zinc-300 font-mono bg-zinc-950 border border-zinc-800 px-2 py-0.5 rounded">
              🔑 {clientConfig.apiKey ? `${maskKey(clientConfig.apiKey)} (Web)` : usage?.keyLabel || 'Key Server'}
            </span>

            {/* Thanh tiến trình Usage hôm nay */}
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span>
                Hôm nay:{' '}
                <strong className="text-zinc-100">
                  {todayImages}/{dailyLimit}
                </strong>{' '}
                ảnh
              </span>
              <div className="w-24 h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${Math.max(todayImages > 0 ? 6 : 0, pct)}%` }}
                />
              </div>
              <span className="hidden sm:inline text-zinc-500">•</span>
              <span className="hidden sm:inline">
                Tổng: <strong className="text-zinc-200">{usage?.imageRequests || 0}</strong> ảnh •{' '}
                <strong className="text-zinc-200">{formatCompactNumber(usage?.totalTokens)}</strong> tokens
              </span>
              <span className="hidden md:inline text-zinc-500">•</span>
              <span className="hidden md:inline text-amber-300/90" title="Ước tính tham khảo theo bảng giá Gemini">
                ~${costUsd.toFixed(3)} ({costVnd.toLocaleString('vi-VN')}đ)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onCheckKey}
              disabled={isCheckingKey}
              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-medium text-zinc-200 transition disabled:opacity-50"
              title="Kiểm tra trực tiếp quota của API Key hiện tại với Google"
            >
              {isCheckingKey ? '⏳ Đang test...' : '🔍 Test Key'}
            </button>

            <a
              href="https://ai.dev/rate-limit"
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-sky-300 transition"
              title="Mở bảng Quota thực tế trên Google AI Studio"
            >
              📊 Google Quota ↗
            </a>

            <button
              onClick={() => setExpanded(!expanded)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                expanded || statusKey === 'free_tier_blocked' || statusKey === 'rate_limited' || statusKey === 'invalid'
                  ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 border-amber-400'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-amber-300 border-zinc-700'
              }`}
            >
              {expanded ? '▲ Thu gọn' : '🔑 Đổi API Key'}
            </button>
          </div>
        </div>

        {/* Cảnh báo nổi bật nếu key hiện tại không tạo được ảnh */}
        {(statusKey === 'free_tier_blocked' || statusKey === 'rate_limited' || statusKey === 'invalid') && !expanded && (
          <div className="px-4 py-1.5 bg-amber-500/10 border-t border-amber-500/20 text-[11px] text-amber-200 flex items-center justify-between gap-2">
            <span>
              {usage?.lastError ||
                'API Key hiện tại đang bị chặn hoặc hết hạn mức tạo ảnh — bấm "🔑 Đổi API Key" để dán key mới ngay!'}
            </span>
            <button
              onClick={() => setExpanded(true)}
              className="text-amber-300 font-semibold underline shrink-0"
            >
              Thay key ngay
            </button>
          </div>
        )}

        {/* Khung mở rộng: Nhập key mới, Key Ring đổi 1 click & chỉnh hạn mức cảnh báo */}
        {expanded && (
          <div className="p-4 border-t border-zinc-800 bg-zinc-950/70 space-y-4 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Cột nhập key mới */}
              <form onSubmit={handleSubmitNewKey} className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200">
                    🔑 Dán Gemini API Key mới (áp dụng ngay, không cần vào Render)
                  </span>
                  <a
                    href="https://aistudio.google.com/api-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-amber-400 hover:underline"
                  >
                    Lấy key tại Google AI Studio ↗
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-7 relative">
                    <input
                      type={showKeyText ? 'text' : 'password'}
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder="Dán API Key (AIza... hoặc AQ...)"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-3 pr-9 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeyText((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 text-xs"
                      title={showKeyText ? 'Ẩn key' : 'Hiện key'}
                    >
                      {showKeyText ? '🙈' : '👁️'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="Tên gợi nhớ (VD: Key Paid 1)"
                    className="sm:col-span-3 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={!keyInput.trim() || isCheckingKey}
                    className="sm:col-span-2 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs transition disabled:opacity-50"
                  >
                    Áp dụng
                  </button>
                </div>

                {/* Danh sách Key đã lưu trong localStorage để đổi nhanh 1 click */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Danh sách Key đã lưu trên trình duyệt này (đổi nhanh 1 click):</span>
                    {clientConfig.apiKey && (
                      <button
                        type="button"
                        onClick={onUseServerKey}
                        className="text-sky-400 hover:underline"
                      >
                        Dùng lại key mặc định Server
                      </button>
                    )}
                  </div>

                  {savedKeys.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 italic">
                      Chưa lưu key dự phòng nào. Dán key ở trên rồi bấm "Áp dụng" để tự động lưu và kiểm tra.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {savedKeys.map((item) => {
                        const isActive = clientConfig.apiKey === item.key;
                        return (
                          <div
                            key={item.key}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition ${
                              isActive
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onApplyKey(item.key, item.label)}
                              className="flex items-center gap-1.5"
                            >
                              <span className="font-semibold">{item.label || 'API Key'}</span>
                              <span className="font-mono text-[10px] opacity-80">{maskKey(item.key)}</span>
                              {isActive && <span className="text-emerald-400 font-bold">✓</span>}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSavedKey(item.key)}
                              className="ml-1 text-zinc-500 hover:text-rose-400"
                              title="Xóa key khỏi danh sách trình duyệt"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </form>

              {/* Cột thống kê Usage chi tiết & đặt mốc cảnh báo */}
              <div className="lg:col-span-5 p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200">📈 Thống kê Usage của Key hiện tại</span>
                  <span className="text-[10px] text-zinc-500">Lưu trên Neon PostgreSQL</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500">Ảnh hôm nay</div>
                    <div className="text-sm font-bold text-amber-400">{todayImages}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500">Tổng lượt gọi</div>
                    <div className="text-sm font-bold text-zinc-100">{usage?.totalRequests || 0}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500">Ước tính phí</div>
                    <div className="text-sm font-bold text-emerald-400">${costUsd.toFixed(2)}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <label className="text-[11px] text-zinc-400 shrink-0">
                    Mốc cảnh báo (ảnh/ngày):
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      value={limitDraft}
                      onChange={(e) => setLimitDraft(e.target.value)}
                      className="w-20 bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-100 text-center"
                    />
                    <button
                      type="button"
                      onClick={handleSaveLimit}
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 border border-zinc-700"
                    >
                      Lưu mốc
                    </button>
                  </div>
                </div>

                {(checkResult?.message || usage?.lastError) && (
                  <div
                    className={`p-2 rounded-lg text-[11px] border ${
                      statusKey === 'ok'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    }`}
                  >
                    {checkResult?.message || usage?.lastError}
                  </div>
                )}

                <p className="text-[10px] text-zinc-500 leading-relaxed">
                  Google không mở API đọc số dư tiền còn lại, nên bảng này ghi nhận số ảnh &amp; token thật từ mỗi lần gọi + trạng thái quota 429 trực tiếp để bạn biết lúc nào sắp hết và đổi key ngay.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
