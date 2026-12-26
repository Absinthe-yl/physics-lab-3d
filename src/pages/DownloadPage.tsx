import React, { useMemo, useState } from 'react';
import { ArrowLeft, Compass, Download } from 'lucide-react';
import { trackAnalyticsEvent } from '../core/analytics';

interface DownloadPageProps {
  onBackHome: () => void;
}

const APK_DOWNLOAD_URL = '/download/sinth-physics-3d.apk';

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /MicroMessenger|QQ\/|Weibo|DingTalk/i.test(navigator.userAgent);
}

export const DownloadPage: React.FC<DownloadPageProps> = ({ onBackHome }) => {
  const isInAppBrowser = useMemo(() => detectInAppBrowser(), []);
  const [showBrowserGuide, setShowBrowserGuide] = useState(isInAppBrowser);

  const handleDownloadClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    trackAnalyticsEvent('apk_download_click', { in_app_browser: isInAppBrowser });
    if (isInAppBrowser) {
      e.preventDefault();
      setShowBrowserGuide(true);
    }
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-y-auto overflow-x-hidden bg-[#f2f4f8] text-slate-900">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: `
            radial-gradient(ellipse 90% 55% at 50% -10%, rgba(255,255,255,0.95), rgba(242,244,248,0) 70%),
            linear-gradient(to right, rgba(148, 163, 184, 0.13) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148, 163, 184, 0.13) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 44px 44px, 44px 44px',
        }}
      />

      {showBrowserGuide && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="fixed right-3 top-3 z-40 max-w-[260px] rounded-2xl bg-slate-900/92 px-4 py-3 text-[12.5px] leading-relaxed text-white shadow-xl backdrop-blur-md"
        >
          <div className="flex items-start gap-2">
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
            <span>请点击右上角选择「在浏览器中打开」后再下载安装</span>
          </div>
        </div>
      )}

      <div className="relative mx-auto flex min-h-full max-w-[440px] flex-col justify-between px-5 pb-[max(32px,env(safe-area-inset-bottom))] pt-[max(20px,env(safe-area-inset-top))]">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="liquid-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-slate-500" />
            返回网页版
          </button>
        </div>

        <main className="my-10">
          <div className="liquid-glass-sheet flex flex-col items-center rounded-[30px] px-7 py-9 text-center sm:px-9 sm:py-10">
            <img
              src="./app-logo.png"
              alt="Sinth物理3D实验室"
              className="h-20 w-20 rounded-[22px] shadow-[0_12px_28px_rgba(15,23,42,0.12)]"
            />

            <h1 className="mt-5 text-[22px] font-semibold tracking-tight text-slate-900">
              Sinth物理3D实验室
            </h1>

            <p className="mt-2 text-[13.5px] text-slate-500">
              离线可用，新实验自动更新
            </p>

            <a
              href={APK_DOWNLOAD_URL}
              download="sinth-physics-3d.apk"
              onClick={handleDownloadClick}
              className="mt-7 flex h-11.5 w-full items-center justify-center gap-2 rounded-full bg-slate-900 text-[14.5px] font-medium text-white shadow-[0_10px_24px_rgba(15,23,42,0.18)] transition hover:bg-slate-800 active:scale-[0.98]"
            >
              <Download className="h-4 w-4" />
              下载安卓安装包
            </a>

            <p className="mt-5 text-[12px] text-slate-400">
              QQ群 720494299
            </p>
          </div>
        </main>

        <div className="h-4" />
      </div>
    </div>
  );
};
