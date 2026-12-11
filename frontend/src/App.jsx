import React, { useState, useEffect, useRef, useCallback } from 'react';
import Header from './components/Header.jsx';
import UploadPanel from './components/UploadPanel.jsx';
import RestoreControls from './components/RestoreControls.jsx';
import IdPhotoControls from './components/IdPhotoControls.jsx';
import PromptAnalyzer from './components/PromptAnalyzer.jsx';
import PreviewPanel from './components/PreviewPanel.jsx';
import HistoryDrawer from './components/HistoryDrawer.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import ErrorAlert from './components/ErrorAlert.jsx';
import ApiKeyUsageCard from './components/ApiKeyUsageCard.jsx';
import {
  fetchHealth,
  analyzePromptApi,
  processImageApi,
  fetchJobsApi,
  fetchJobDetailApi,
  deleteJobApi,
  fetchApiUsageApi,
  checkApiKeyApi,
  updateUsageLimitApi,
} from './services/api.js';
import {
  rotateDataUrl,
  getCroppedSource,
  prepareImageForApi,
  downloadHighResImage,
  exportIdPrintSheet,
} from './utils/imageUtils.js';
import { createUserError, createSystemError, normalizeClientError } from './utils/errorHelper.js';

const CLIENT_CONFIG_KEY = 'studio_ai_client_config_v2';
const SAVED_KEYS_STORAGE = 'studio_ai_saved_keys_v1';
const MAX_UPLOAD_MB = 50;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/bmp', 'image/gif'];

function readClientConfig() {
  try {
    const raw =
      localStorage.getItem(CLIENT_CONFIG_KEY) ||
      sessionStorage.getItem('studio_ai_client_config');
    return raw ? JSON.parse(raw) : { apiKey: '', imageModel: '', visionModel: '' };
  } catch {
    return { apiKey: '', imageModel: '', visionModel: '' };
  }
}

function readSavedKeys() {
  try {
    const raw = localStorage.getItem(SAVED_KEYS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [mode, setMode] = useState('restore'); // 'restore' | 'idphoto'
  const [originalImg, setOriginalImg] = useState(null);
  const [imgMeta, setImgMeta] = useState({ name: '', width: 0, height: 0, sizeKB: 0 });
  const [processedImg, setProcessedImg] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingElapsedSec, setProcessingElapsedSec] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusText, setStatusText] = useState('Sẵn sàng');
  const [appError, setAppError] = useState(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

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
  const [clientConfig, setClientConfig] = useState(readClientConfig);
  const [savedKeys, setSavedKeys] = useState(readSavedKeys);
  const [apiUsage, setApiUsage] = useState(null);
  const [keyPanelExpanded, setKeyPanelExpanded] = useState(false);
  const [isCheckingKey, setIsCheckingKey] = useState(false);
  const [checkResult, setCheckResult] = useState(null);

  const fileInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const lastRetryActionRef = useRef(null);

  // Theo dõi trạng thái mạng online/offline
  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      setAppError(
        createSystemError({
          code: 'NETWORK_OFFLINE',
          title: 'Mất kết nối Internet',
          message: 'Thiết bị của bạn vừa ngắt kết nối mạng.',
          suggestion: 'Kết nối lại Internet để tiếp tục xử lý AI và đồng bộ lịch sử PostgreSQL.',
        })
      );
    };
    const handleOnline = () => {
      setIsOffline(false);
      setAppError((prev) => (prev?.code === 'NETWORK_OFFLINE' ? null : prev));
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Bộ đếm giây trong lúc xử lý AI để người dùng luôn thấy hệ thống đang chạy (không bị tưởng là đơ)
  useEffect(() => {
    if (!isProcessing) {
      setProcessingElapsedSec(0);
      return;
    }
    const started = Date.now();
    const interval = setInterval(() => {
      setProcessingElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [isProcessing]);

  const reportError = useCallback((err, fallbackTitle, retryFn = null) => {
    const normalized = normalizeClientError(err, fallbackTitle);
    lastRetryActionRef.current = retryFn;
    setAppError(normalized);
  }, []);

  const refreshHealthAndJobs = useCallback(async ({ showErrors = false } = {}) => {
    try {
      const h = await fetchHealth();
      setHealth(h);
      setDbConnected(Boolean(h?.database?.connected));
    } catch (err) {
      setHealth(null);
      setDbConnected(false);
      if (showErrors) {
        reportError(err, 'Không kiểm tra được trạng thái Backend', () =>
          refreshHealthAndJobs({ showErrors: true })
        );
      }
      return;
    }

    try {
      const res = await fetchJobsApi(25);
      setJobs(res.jobs || []);
      if (typeof res.dbConnected === 'boolean') {
        setDbConnected(res.dbConnected);
      }
    } catch (err) {
      if (showErrors) {
        reportError(err, 'Không tải được lịch sử từ PostgreSQL', () =>
          refreshHealthAndJobs({ showErrors: true })
        );
      }
    }
  }, [reportError]);

  const refreshUsage = useCallback(async (configOverride) => {
    try {
      const res = await fetchApiUsageApi(configOverride ?? clientConfig);
      if (res?.usage) setApiUsage(res.usage);
    } catch {
      // Bỏ qua nếu backend đang khởi động
    }
  }, [clientConfig]);

  useEffect(() => {
    refreshHealthAndJobs();
  }, [refreshHealthAndJobs]);

  useEffect(() => {
    refreshUsage(clientConfig);
  }, [clientConfig, refreshUsage]);

  const loadFile = useCallback((file) => {
    if (!file) return;
    setAppError(null);
    lastRetryActionRef.current = null;

    if (file.size === 0) {
      setAppError(
        createUserError({
          code: 'EMPTY_FILE',
          title: 'Tệp ảnh rỗng (0 KB)',
          message: `Tệp "${file.name || 'ảnh'}" không có dữ liệu.`,
          suggestion: 'Hãy chọn một tệp ảnh hợp lệ khác từ máy tính.',
        })
      );
      return;
    }

    const sizeMB = file.size / (1024 * 1024);
    if (sizeMB > MAX_UPLOAD_MB) {
      setAppError(
        createUserError({
          code: 'FILE_TOO_LARGE',
          title: `Ảnh quá lớn (${sizeMB.toFixed(1)} MB)`,
          message: `Dung lượng tệp vượt mức tối đa ${MAX_UPLOAD_MB} MB cho phép trên trình duyệt.`,
          suggestion: 'Hãy nén ảnh hoặc xuất lại dưới dạng JPG dưới 50 MB rồi tải lên.',
        })
      );
      return;
    }

    const mime = (file.type || '').toLowerCase();
    if (mime && !ALLOWED_IMAGE_TYPES.includes(mime)) {
      setAppError(
        createUserError({
          code: 'UNSUPPORTED_FILE_TYPE',
          title: 'Định dạng tệp chưa được hỗ trợ',
          message: `Tệp "${file.name}" có định dạng "${mime}" không phải ảnh chuẩn trình duyệt (JPG, PNG, WEBP).`,
          suggestion: 'Nếu là ảnh HEIC (iPhone), TIFF hoặc PSD, hãy đổi sang JPG/PNG trước khi tải lên.',
        })
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setAppError(
        createUserError({
          code: 'FILE_READ_FAILED',
          title: 'Không đọc được tệp từ máy',
          message: 'Trình duyệt không thể đọc tệp ảnh này (tệp có thể bị hỏng hoặc thiếu quyền truy cập).',
          suggestion: 'Thử sao chép ảnh sang thư mục khác hoặc chọn lại tệp.',
        })
      );
    };

    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => {
        setAppError(
          createUserError({
            code: 'IMAGE_DECODE_FAILED',
            title: 'Ảnh bị hỏng hoặc sai định dạng thực tế',
            message: `Không thể giải mã hình ảnh từ tệp "${file.name || 'clipboard'}".`,
            suggestion: 'Kiểm tra xem tệp có mở xem bình thường trên máy không, sau đó lưu lại dạng JPG/PNG.',
          })
        );
      };
      img.onload = () => {
        if (img.width < 64 || img.height < 64) {
          setAppError(
            createUserError({
              code: 'IMAGE_TOO_SMALL',
              title: `Ảnh quá nhỏ (${img.width}×${img.height}px)`,
              message: 'Độ phân giải ảnh quá thấp nên AI khó nhận diện khuôn mặt để phục hồi.',
              suggestion: 'Bạn vẫn có thể thử xử lý, nhưng nên dùng ảnh tối thiểu 300×300px để kết quả đẹp.',
            })
          );
        }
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
          const pastedFile = item.getAsFile();
          if (pastedFile) loadFile(pastedFile);
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadFile]);

  const handleInvalidDrop = (file) => {
    setAppError(
      createUserError({
        code: 'INVALID_DROP_FILE',
        title: 'Tệp kéo thả không phải hình ảnh',
        message: `Tệp "${file.name}" (${file.type || 'không rõ loại'}) không phải file ảnh.`,
        suggestion: 'Vui lòng kéo thả tệp có đuôi .jpg, .png hoặc .webp.',
      })
    );
  };

  const handleRotate = async (deg) => {
    if (!originalImg) return;
    try {
      setAppError(null);
      const rotated = await rotateDataUrl(originalImg, deg);
      setOriginalImg(rotated.dataUrl);
      setProcessedImg(null);
      setImgMeta((prev) => ({ ...prev, width: rotated.width, height: rotated.height }));
    } catch (err) {
      reportError(err, 'Không thể xoay ảnh trên trình duyệt');
    }
  };

  const getCurrentOptions = () =>
    mode === 'restore'
      ? { optScratch, optFace, optColorize, optLighting, restoreBg, restoreOutfit }
      : { idSize, idBgColor, idOutfit, idNeatHair, idEvenLight, cropZoom, cropOffsetY };

  const handleAnalyzePrompt = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setAppError(null);
    lastRetryActionRef.current = null;

    const controller = new AbortController();
    abortControllerRef.current = controller;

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
        clientConfig,
        controller.signal
      );
      setPromptAnalysis(res.analysis);
      if (res.usage) setApiUsage(res.usage);
    } catch (err) {
      reportError(err, 'Không thể phân tích & tối ưu Prompt', handleAnalyzePrompt);
      refreshUsage();
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsAnalyzing(false);
    }
  };

  const handleCancelProcessing = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleProcessAI = async () => {
    if (isProcessing) return;
    if (!originalImg) {
      setAppError(
        createUserError({
          code: 'MISSING_IMAGE',
          title: 'Bạn chưa chọn ảnh đầu vào',
          message: 'Cần tải lên ít nhất một bức ảnh trước khi bấm xử lý AI.',
          suggestion: 'Nhấn vào ô "1. Ảnh đầu vào" bên trái, kéo thả file ảnh hoặc nhấn Ctrl+V để dán ảnh.',
        })
      );
      return;
    }

    setIsProcessing(true);
    setAppError(null);
    lastRetryActionRef.current = null;
    setStatusText('Đang nén & gửi ảnh tới Nano Banana...');

    const controller = new AbortController();
    abortControllerRef.current = controller;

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

      setStatusText('Đang xử lý bằng Nano Banana...');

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
        clientConfig,
        controller.signal
      );

      if (mode === 'idphoto' && croppedInput !== originalImg) {
        setOriginalImg(croppedInput);
        setCropZoom(100);
        setCropOffsetY(0);
      }

      setProcessedImg(res.processedImage);
      if (res.usage) setApiUsage(res.usage);
      setComparePos(50);
      setStatusText(
        res.savedToDb
          ? `Hoàn tất ✓ (${(res.processingMs / 1000).toFixed(1)}s • Đã lưu DB)`
          : `Hoàn tất ✓ (${(res.processingMs / 1000).toFixed(1)}s)`
      );
      refreshHealthAndJobs();
    } catch (err) {
      const normalized = normalizeClientError(err, 'Xử lý ảnh AI thất bại');
      reportError(normalized, 'Xử lý ảnh AI thất bại', handleProcessAI);
      setStatusText(
        normalized.code === 'USER_ABORTED' ? 'Đã hủy xử lý' : `Lỗi: ${normalized.code}`
      );
      refreshUsage();
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  };

  const handleDownloadHighRes = async () => {
    const target = processedImg || originalImg;
    if (!target) {
      setAppError(
        createUserError({
          code: 'NO_IMAGE_TO_EXPORT',
          title: 'Chưa có ảnh để tải xuống',
          message: 'Bạn cần tải ảnh lên hoặc xử lý ảnh trước khi xuất file chất lượng cao.',
          suggestion: 'Chọn một ảnh ở mục "1. Ảnh đầu vào" rồi thử lại.',
        })
      );
      return;
    }

    try {
      setAppError(null);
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
    } catch (err) {
      reportError(err, 'Không thể xuất ảnh chất lượng cao', handleDownloadHighRes);
    }
  };

  const handleExportPrintSheet = async () => {
    const target = processedImg || originalImg;
    if (!target) {
      setAppError(
        createUserError({
          code: 'NO_IMAGE_TO_PRINT',
          title: 'Chưa có ảnh để xếp trang in',
          message: 'Bạn cần có ảnh trước khi tạo trang in ảnh thẻ 10×15 / 20×30 cm.',
          suggestion: 'Tải ảnh lên và xử lý ảnh thẻ ở cột bên trái trước nhé.',
        })
      );
      return;
    }

    try {
      setAppError(null);
      const source =
        !processedImg && mode === 'idphoto'
          ? await getCroppedSource(target, { mode, idSize, cropZoom, cropOffsetY })
          : target;
      await exportIdPrintSheet({ targetDataUrl: source, exportSize, idSize });
    } catch (err) {
      reportError(err, 'Không thể xếp trang in ảnh thẻ', handleExportPrintSheet);
    }
  };

  const handleLoadJobFromHistory = async (jobId) => {
    setLoadingJobId(jobId);
    setAppError(null);
    try {
      const res = await fetchJobDetailApi(jobId);
      const job = res.job;
      if (!job) {
        throw createUserError({
          code: 'JOB_EMPTY',
          title: 'Bản ghi lịch sử trống',
          message: 'Không có dữ liệu ảnh trong bản ghi này.',
          suggestion: 'Hãy thử chọn một bản ghi khác trong danh sách.',
        });
      }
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
    } catch (err) {
      reportError(err, 'Không tải được ảnh từ lịch sử PostgreSQL', () =>
        handleLoadJobFromHistory(jobId)
      );
    } finally {
      setLoadingJobId(null);
    }
  };

  const handleDeleteJob = async (jobId) => {
    try {
      setAppError(null);
      await deleteJobApi(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      reportError(err, 'Không xóa được bản ghi lịch sử', () => handleDeleteJob(jobId));
    }
  };

  const persistClientConfig = (next) => {
    setClientConfig(next);
    try {
      localStorage.setItem(CLIENT_CONFIG_KEY, JSON.stringify(next));
    } catch (err) {
      reportError(err, 'Không lưu được cấu hình vào trình duyệt');
    }
  };

  const persistSavedKeys = (nextList) => {
    setSavedKeys(nextList);
    try {
      localStorage.setItem(SAVED_KEYS_STORAGE, JSON.stringify(nextList));
    } catch {
      // Ignore quota error
    }
  };

  const handleCheckKey = async (configOverride) => {
    setIsCheckingKey(true);
    setCheckResult(null);
    setAppError(null);
    try {
      const res = await checkApiKeyApi(configOverride ?? clientConfig);
      if (res?.usage) setApiUsage(res.usage);
      if (res?.check) setCheckResult(res.check);
    } catch (err) {
      reportError(err, 'Không thể kiểm tra API Key', () => handleCheckKey(configOverride));
    } finally {
      setIsCheckingKey(false);
    }
  };

  const handleApplyKey = (rawKey, label = '') => {
    const cleaned = rawKey.trim();
    if (!cleaned) return;
    const nextConfig = { ...clientConfig, apiKey: cleaned };
    persistClientConfig(nextConfig);

    const existingIdx = savedKeys.findIndex((item) => item.key === cleaned);
    const nextLabel = label || (existingIdx >= 0 ? savedKeys[existingIdx].label : `Key #${savedKeys.length + 1}`);
    const nextList =
      existingIdx >= 0
        ? savedKeys.map((item, idx) => (idx === existingIdx ? { ...item, label: nextLabel } : item))
        : [{ key: cleaned, label: nextLabel, addedAt: new Date().toISOString() }, ...savedKeys].slice(0, 10);
    persistSavedKeys(nextList);

    // Tự động kiểm tra ngay quota của key vừa dán
    handleCheckKey(nextConfig);
  };

  const handleUseServerKey = () => {
    const nextConfig = { ...clientConfig, apiKey: '' };
    persistClientConfig(nextConfig);
    setCheckResult(null);
    refreshUsage(nextConfig);
  };

  const handleRemoveSavedKey = (keyToRemove) => {
    const nextList = savedKeys.filter((item) => item.key !== keyToRemove);
    persistSavedKeys(nextList);
    if (clientConfig.apiKey === keyToRemove) {
      handleUseServerKey();
    }
  };

  const handleUpdateDailyLimit = async (limitVal) => {
    try {
      const res = await updateUsageLimitApi(limitVal, clientConfig);
      if (res?.usage) setApiUsage(res.usage);
    } catch (err) {
      reportError(err, 'Không lưu được mốc cảnh báo ngày');
    }
  };

  const handleSaveClientConfig = (next) => {
    setAppError(null);
    persistClientConfig(next);
    if (next.apiKey) {
      handleApplyKey(next.apiKey);
    } else {
      refreshUsage(next);
    }
  };

  const handleRetryLastAction = () => {
    const fn = lastRetryActionRef.current;
    if (typeof fn === 'function') {
      fn();
    } else {
      setAppError(null);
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
          refreshHealthAndJobs({ showErrors: true });
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {isOffline && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs px-4 py-2 text-center">
          📡 Trình duyệt đang ngoại tuyến (Offline) — kết nối lại mạng để gọi AI &amp; đồng bộ cơ sở dữ liệu.
        </div>
      )}

      <ApiKeyUsageCard
        clientConfig={clientConfig}
        savedKeys={savedKeys}
        usage={apiUsage}
        isCheckingKey={isCheckingKey}
        checkResult={checkResult}
        expanded={keyPanelExpanded}
        setExpanded={setKeyPanelExpanded}
        onApplyKey={handleApplyKey}
        onUseServerKey={handleUseServerKey}
        onRemoveSavedKey={handleRemoveSavedKey}
        onCheckKey={() => handleCheckKey()}
        onUpdateDailyLimit={handleUpdateDailyLimit}
      />

      {appError && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-3">
          <ErrorAlert
            error={appError}
            onClose={() => setAppError(null)}
            onRetry={lastRetryActionRef.current ? handleRetryLastAction : null}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenKeyPanel={() => setKeyPanelExpanded(true)}
          />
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
            onInvalidDrop={handleInvalidDrop}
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
            <span>
              {isProcessing
                ? `⏳ Đang xử lý AI (${processingElapsedSec}s)...`
                : '✨ Bắt Đầu Xử Lý Bằng AI'}
            </span>
          </button>
        </div>

        {/* Right Preview Panel */}
        <PreviewPanel
          mode={mode}
          originalImg={originalImg}
          processedImg={processedImg}
          isProcessing={isProcessing}
          processingElapsedSec={processingElapsedSec}
          onCancelProcessing={handleCancelProcessing}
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
        onRefresh={() => refreshHealthAndJobs({ showErrors: true })}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        health={health}
        clientConfig={clientConfig}
        onSaveConfig={handleSaveClientConfig}
        onRefreshHealth={() => refreshHealthAndJobs({ showErrors: true })}
      />
    </div>
  );
}
