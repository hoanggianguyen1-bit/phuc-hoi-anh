import React, { useState, useEffect, useRef, useCallback } from 'react';
import Header from './components/Header.jsx';
import UploadPanel from './components/UploadPanel.jsx';
import RestoreControls from './components/RestoreControls.jsx';
import IdPhotoControls from './components/IdPhotoControls.jsx';
import PromptAnalyzer from './components/PromptAnalyzer.jsx';
import PreviewPanel from './components/PreviewPanel.jsx';
import HistoryDrawer from './components/HistoryDrawer.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import {
  fetchHealth,
  analyzePromptApi,
  processImageApi,
  fetchJobsApi,
  fetchJobDetailApi,
  deleteJobApi,
} from './services/api.js';
import {
  rotateDataUrl,
  getCroppedSource,
  prepareImageForApi,
  downloadHighResImage,
  exportIdPrintSheet,
} from './utils/imageUtils.js';

const SESSION_CONFIG_KEY = 'studio_ai_client_config';

function readSessionConfig() {
  try {
    const raw = sessionStorage.getItem(SESSION_CONFIG_KEY);
    return raw ? JSON.parse(raw) : { apiKey: '', imageModel: '', visionModel: '' };
  } catch {
    return { apiKey: '', imageModel: '', visionModel: '' };
  }
}

export default function App() {
  const [mode, setMode] = useState('restore'); // 'restore' | 'idphoto'
  const [originalImg, setOriginalImg] = useState(null);
  const [imgMeta, setImgMeta] = useState({ name: '', width: 0, height: 0, sizeKB: 0 });
  const [processedImg, setProcessedImg] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusText, setStatusText] = useState('Sẵn sàng');
  const [errorBanner, setErrorBanner] = useState('');

  // Tùy chọn Phục hồi ảnh cũ
  const [optScratch, setOptScratch] = useState(true);
  const [optFace, setOptFace] = useState(true);
  const [optColorize, setOptColorize] = useState(true);
  const [optLighting, setOptLighting] = useState(true);
  const [restoreBg, setRestoreBg] = useState('keep');
  const [restoreOutfit, setRestoreOutfit] = useState('keep');

  // Tùy chọn Ảnh thẻ ICAO & Crop
  const [idSize, setIdSize] = useState('3x4');
  const [idBgColor, setIdBgColor] = useState('blue');
  const [idOutfit, setIdOutfit] = useState('keep');
  const [idNeatHair, setIdNeatHair] = useState(true);
  const [idEvenLight, setIdEvenLight] = useState(true);
  const [showIcaoGuide, setShowIcaoGuide] = useState(true);
  const [cropZoom, setCropZoom] = useState(100);
  const [cropOffsetY, setCropOffsetY] = useState(0);

  // Ghi chú & Phân tích Prompt AI
  const [customPrompt, setCustomPrompt] = useState('');
  const [overridePrompt, setOverridePrompt] = useState('');
  const [promptAnalysis, setPromptAnalysis] = useState(null);

  // Xem trước, So sánh Trước/Sau & Xuất ảnh
  const [comparePos, setComparePos] = useState(50);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [exportSize, setExportSize] = useState('orig');
  const [exportUpscale, setExportUpscale] = useState('2');
  const [exportFormat, setExportFormat] = useState('image/png');

  // Backend health, PostgreSQL History & Settings
  const [health, setHealth] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [dbConnected, setDbConnected] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadingJobId, setLoadingJobId] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clientConfig, setClientConfig] = useState(readSessionConfig);

  const fileInputRef = useRef(null);

  const refreshHealthAndJobs = useCallback(async () => {
    try {
      const h = await fetchHealth();
      setHealth(h);
      setDbConnected(Boolean(h?.database?.connected));
    } catch {
      setHealth(null);
      setDbConnected(false);
    }

    try {
      const res = await fetchJobsApi(25);
      setJobs(res.jobs || []);
      if (typeof res.dbConnected === 'boolean') {
        setDbConnected(res.dbConnected);
      }
    } catch {
      // Backend có thể chưa chạy khi xem UI độc lập
    }
  }, []);

  useEffect(() => {
    refreshHealthAndJobs();
  }, [refreshHealthAndJobs]);

  const loadFile = useCallback((file) => {
    if (!file) return;
    setErrorBanner('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        setOriginalImg(ev.target.result);
        setProcessedImg(null);
        setCropZoom(100);
        setCropOffsetY(0);
        setImgMeta({
          name: file.name || 'Ảnh dán từ Clipboard',
          width: img.width,
          height: img.height,
          sizeKB: Math.round(file.size / 1024),
        });
        setStatusText('Đã tải ảnh');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }, []);

  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          loadFile(item.getAsFile());
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadFile]);

  const handleRotate = async (deg) => {
    if (!originalImg) return;
    const rotated = await rotateDataUrl(originalImg, deg);
    setOriginalImg(rotated.dataUrl);
    setProcessedImg(null);
    setImgMeta((prev) => ({ ...prev, width: rotated.width, height: rotated.height }));
  };

  const getCurrentOptions = () =>
    mode === 'restore'
      ? { optScratch, optFace, optColorize, optLighting, restoreBg, restoreOutfit }
      : { idSize, idBgColor, idOutfit, idNeatHair, idEvenLight, cropZoom, cropOffsetY };

  const handleAnalyzePrompt = async () => {
    setIsAnalyzing(true);
    setErrorBanner('');
    try {
      const croppedPreview = originalImg
        ? await getCroppedSource(originalImg, { mode, idSize, cropZoom, cropOffsetY })
        : null;
      const optimizedPreview = croppedPreview
        ? await prepareImageForApi(croppedPreview, { maxDimension: 1024, quality: 0.82 })
        : null;
      const res = await analyzePromptApi(
        {
          imageDataUrl: optimizedPreview,
          mode,
          options: getCurrentOptions(),
          customPrompt,
          imgMeta,
        },
        clientConfig
      );
      setPromptAnalysis(res.analysis);
    } catch (err) {
      setErrorBanner(err.message || 'Không thể phân tích prompt.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleProcessAI = async () => {
    if (!originalImg) {
      setErrorBanner('Vui lòng tải ảnh lên trước khi xử lý!');
      return;
    }
    setIsProcessing(true);
    setErrorBanner('');
    setStatusText('Đang xử lý bằng Nano Banana...');

    try {
      const croppedInput = await getCroppedSource(originalImg, {
        mode,
        idSize,
        cropZoom,
        cropOffsetY,
      });
      const optimizedInput = await prepareImageForApi(croppedInput, {
        maxDimension: 2048,
        quality: 0.9,
      });

      const res = await processImageApi(
        {
          imageDataUrl: optimizedInput,
          mode,
          options: getCurrentOptions(),
          customPrompt,
          overridePrompt,
          imgMeta,
          saveToHistory: true,
        },
        clientConfig
      );

      // Cập nhật ảnh gốc theo vùng đã crop khi ở chế độ ảnh thẻ để slider Trước/Sau khớp 100%
      if (mode === 'idphoto' && croppedInput !== originalImg) {
        setOriginalImg(croppedInput);
        setCropZoom(100);
        setCropOffsetY(0);
      }

      setProcessedImg(res.processedImage);
      setComparePos(50);
      setStatusText(
        res.savedToDb
          ? `Hoàn tất ✓ (${(res.processingMs / 1000).toFixed(1)}s • Đã lưu DB)`
          : `Hoàn tất ✓ (${(res.processingMs / 1000).toFixed(1)}s)`
      );
      refreshHealthAndJobs();
    } catch (err) {
      setErrorBanner(err.message || 'Không thể xử lý ảnh bằng AI.');
      setStatusText('Lỗi xử lý AI');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadHighRes = async () => {
    const target = processedImg || originalImg;
    if (!target) {
      setErrorBanner('Chưa có ảnh để xuất!');
      return;
    }
    const source =
      !processedImg && mode === 'idphoto'
        ? await getCroppedSource(target, { mode, idSize, cropZoom, cropOffsetY })
        : target;
    await downloadHighResImage({
      targetDataUrl: source,
      exportSize,
      exportUpscale,
      exportFormat,
    });
  };

  const handleExportPrintSheet = async () => {
    const target = processedImg || originalImg;
    if (!target) {
      setErrorBanner('Chưa có ảnh để xếp trang in!');
      return;
    }
    const source =
      !processedImg && mode === 'idphoto'
        ? await getCroppedSource(target, { mode, idSize, cropZoom, cropOffsetY })
        : target;
    await exportIdPrintSheet({ targetDataUrl: source, exportSize, idSize });
  };

  const handleLoadJobFromHistory = async (jobId) => {
    setLoadingJobId(jobId);
    try {
      const res = await fetchJobDetailApi(jobId);
      const job = res.job;
      if (job) {
        setMode(job.mode || 'restore');
        setOriginalImg(job.original_image || job.processed_image);
        setProcessedImg(job.processed_image || null);
        setImgMeta({
          name: job.original_filename || 'Ảnh từ lịch sử',
          width: job.original_width || 0,
          height: job.original_height || 0,
          sizeKB: 0,
        });
        setCustomPrompt(job.custom_prompt || '');
        setOverridePrompt('');
        setComparePos(50);
        setStatusText('Đã mở từ lịch sử PostgreSQL');
        setHistoryOpen(false);
      }
    } catch (err) {
      setErrorBanner(err.message || 'Không tải được ảnh từ lịch sử.');
    } finally {
      setLoadingJobId(null);
    }
  };

  const handleDeleteJob = async (jobId) => {
    try {
      await deleteJobApi(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      setErrorBanner(err.message || 'Không xóa được bản ghi.');
    }
  };

  const handleSaveClientConfig = (next) => {
    setClientConfig(next);
    try {
      sessionStorage.setItem(SESSION_CONFIG_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        health={health}
        hasClientKey={Boolean(clientConfig.apiKey)}
        historyCount={jobs.length}
        onOpenHistory={() => {
          setHistoryOpen(true);
          refreshHealthAndJobs();
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {errorBanner && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-3">
          <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
            <span>⚠️ {errorBanner}</span>
            <button
              onClick={() => setErrorBanner('')}
              className="text-rose-200 hover:text-white shrink-0"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace — chuẩn layout 12 cột của index.html */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Panel */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-900 border border-zinc-800">
            <button
              onClick={() => {
                setMode('restore');
                setOverridePrompt('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition ${
                mode === 'restore'
                  ? 'bg-amber-500 text-zinc-950 shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              ✨ Phục Hồi Ảnh Cũ
            </button>
            <button
              onClick={() => {
                setMode('idphoto');
                setOverridePrompt('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition ${
                mode === 'idphoto'
                  ? 'bg-amber-500 text-zinc-950 shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              🪪 Làm Ảnh Thẻ Chuẩn
            </button>
          </div>

          <UploadPanel
            originalImg={originalImg}
            imgMeta={imgMeta}
            fileInputRef={fileInputRef}
            onLoadFile={loadFile}
            onRotate={handleRotate}
          />

          {mode === 'restore' ? (
            <RestoreControls
              optScratch={optScratch}
              setOptScratch={setOptScratch}
              optFace={optFace}
              setOptFace={setOptFace}
              optColorize={optColorize}
              setOptColorize={setOptColorize}
              optLighting={optLighting}
              setOptLighting={setOptLighting}
              restoreBg={restoreBg}
              setRestoreBg={setRestoreBg}
              restoreOutfit={restoreOutfit}
              setRestoreOutfit={setRestoreOutfit}
            />
          ) : (
            <IdPhotoControls
              idSize={idSize}
              setIdSize={setIdSize}
              idBgColor={idBgColor}
              setIdBgColor={setIdBgColor}
              idOutfit={idOutfit}
              setIdOutfit={setIdOutfit}
              idNeatHair={idNeatHair}
              setIdNeatHair={setIdNeatHair}
              idEvenLight={idEvenLight}
              setIdEvenLight={setIdEvenLight}
              showIcaoGuide={showIcaoGuide}
              setShowIcaoGuide={setShowIcaoGuide}
              cropZoom={cropZoom}
              setCropZoom={setCropZoom}
              cropOffsetY={cropOffsetY}
              setCropOffsetY={setCropOffsetY}
            />
          )}

          <PromptAnalyzer
            customPrompt={customPrompt}
            setCustomPrompt={setCustomPrompt}
            overridePrompt={overridePrompt}
            setOverridePrompt={setOverridePrompt}
            promptAnalysis={promptAnalysis}
            isAnalyzing={isAnalyzing}
            onAnalyze={handleAnalyzePrompt}
          />

          <button
            onClick={handleProcessAI}
            disabled={isProcessing}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-sm shadow-lg shadow-amber-500/20 transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <span>{isProcessing ? '⏳ Đang xử lý AI...' : '✨ Bắt Đầu Xử Lý Bằng AI'}</span>
          </button>
        </div>

        {/* Right Preview Panel */}
        <PreviewPanel
          mode={mode}
          originalImg={originalImg}
          processedImg={processedImg}
          isProcessing={isProcessing}
          statusText={statusText}
          previewZoom={previewZoom}
          setPreviewZoom={setPreviewZoom}
          comparePos={comparePos}
          setComparePos={setComparePos}
          showIcaoGuide={showIcaoGuide}
          idSize={idSize}
          cropZoom={cropZoom}
          cropOffsetY={cropOffsetY}
          exportSize={exportSize}
          setExportSize={setExportSize}
          exportUpscale={exportUpscale}
          setExportUpscale={setExportUpscale}
          exportFormat={exportFormat}
          setExportFormat={setExportFormat}
          onDownloadHighRes={handleDownloadHighRes}
          onExportPrintSheet={handleExportPrintSheet}
        />
      </main>

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        jobs={jobs}
        dbConnected={dbConnected}
        loadingJobId={loadingJobId}
        onLoadJob={handleLoadJobFromHistory}
        onDeleteJob={handleDeleteJob}
        onRefresh={refreshHealthAndJobs}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        health={health}
        clientConfig={clientConfig}
        onSaveConfig={handleSaveClientConfig}
        onRefreshHealth={refreshHealthAndJobs}
      />
    </div>
  );
}
