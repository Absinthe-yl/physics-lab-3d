import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Download,
  RefreshCw,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { trackAnalyticsEvent } from '../core/analytics';

interface DownloadPageProps {
  onBackHome: () => void;
}

const APK_DOWNLOAD_URL = '/download/sinth-physics-3d.apk';

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /MicroMessenger|QQ\/|Weibo|DingTalk/i.test(ua);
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
          className="fixed right-3 top-3 z-40 max-w-[270px] rounded-2xl bg-slate-900/92 px-4 py-3 text-[12.5px] leading-relaxed text-white shadow-xl backdrop-blur-md"
        >
          <div className="flex items-start gap-2">
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
            <span>
              当前处于内置浏览器，请点击右上角菜单选择「在浏览器中打开」后再下载安装。
            </span>
          </div>
        </div>
      )}

      <div className="relative mx-auto flex min-h-full max-w-[520px] flex-col justify-between px-5 pb-[max(32px,env(safe-area-inset-bottom))] pt-[max(20px,env(safe-area-inset-top))]">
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

        <main className="my-8">
          <div className="liquid-glass-sheet rounded-[30px] p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-[18px] bg-slate-900 text-white shadow-md">
                <Smartphone className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-[21px] font-semibold tracking-tight text-slate-900 sm:text-[23px]">
                  Sinth物理3D实验室
                </h1>
                <p className="mt-1 text-[13px] font-medium text-slate-500">
                  Android 正式版 v1.0.0 约 4.8 MB
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-white/70 px-3.5 py-3 ring-1 ring-slate-900/[0.05]">
                <WifiOff className="h-4 w-4 text-slate-700" />
                <div className="mt-2 text-[13px] font-semibold text-slate-900">
                  离线可做实验
                </div>
                <div className="mt-0.5 text-[11.5px] text-slate-500">
                  内置全部 3D 模型
                </div>
              </div>
              <div className="rounded-2xl bg-white/70 px-3.5 py-3 ring-1 ring-slate-900/[0.05]">
                <RefreshCw className="h-4 w-4 text-slate-700" />
                <div className="mt-2 text-[13px] font-semibold text-slate-900">
                  新实验自动更新
                </div>
                <div className="mt-0.5 text-[11.5px] text-slate-500">
                  无需重复下载安装包
                </div>
              </div>
            </div>

            <a
              href={APK_DOWNLOAD_URL}
              download="sinth-physics-3d.apk"
              onClick={handleDownloadClick}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-slate-900 text-[15px] font-semibold text-white shadow-[0_12px_28px_rgba(15,23,42,0.22)] transition hover:bg-slate-800 active:scale-[0.98]"
            >
              <Download className="h-4.5 w-4.5" />
              下载安卓安装包
            </a>

            <div className="mt-4 flex items-center justify-between border-t border-slate-900/[0.07] pt-3.5 text-[12px] text-slate-500">
              <span>支持 Android 6.0 及以上</span>
              <span>QQ群 720494299</span>
            </div>
          </div>
        </main>

        <footer className="text-center text-[11.5px] text-slate-400">
          安装时如系统提示未知来源，允许浏览器安装即可
        </footer>
      </div>
    </div>
  );
};
