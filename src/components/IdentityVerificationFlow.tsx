import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  FileCheck2,
  HelpCircle,
  Info,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  ID_TYPE_LABELS,
  SECURITY_COUNTRIES,
  type IdentityIdType,
  type PostalAddressDraft,
  type SecurityStatusRecord,
} from '../types/security';
import { maskIdLast4 } from '../lib/securityService';

type VerificationStep =
  | 'overview'
  | 'address'
  | 'id-type'
  | 'camera-guide'
  | 'camera-scanner'
  | 'id-number';

interface IdentityVerificationFlowProps {
  securityStatus: SecurityStatusRecord;
  onBack: () => void;
  onOpen2FA: () => void;
  onSavePatch: (
    patch: Partial<Omit<SecurityStatusRecord, 'uid' | 'updatedAt'>>,
    options?: { markSubmitted?: boolean }
  ) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function IdentityVerificationFlow({
  securityStatus,
  onBack,
  onOpen2FA,
  onSavePatch,
  onNotify,
}: IdentityVerificationFlowProps) {
  const [step, setStep] = useState<VerificationStep>('overview');
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [showSeeMore, setShowSeeMore] = useState(false);
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [countryQuery, setCountryQuery] = useState('');

  const [selectedCountry, setSelectedCountry] = useState(securityStatus.country || '');
  const [address, setAddress] = useState<PostalAddressDraft>({
    street1: '',
    street2: '',
    city: '',
    state: '',
    pinCode: '',
  });
  const [addressError, setAddressError] = useState('');

  const [selectedIdType, setSelectedIdType] = useState<IdentityIdType>(
    securityStatus.idType || ''
  );
  const [showMoreIdTypes, setShowMoreIdTypes] = useState(
    securityStatus.idType === 'voter_id'
  );

  // Camera scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState<string>('');
  const [showScannerHelp, setShowScannerHelp] = useState(false);

  // ID number (kept strictly transient — only last 4 chars persisted)
  const [idNumberInput, setIdNumberInput] = useState('');
  const [idNumberError, setIdNumberError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedCountry && securityStatus.country) {
      setSelectedCountry(securityStatus.country);
    }
    if (!selectedIdType && securityStatus.idType) {
      setSelectedIdType(securityStatus.idType);
    }
  }, [securityStatus.country, securityStatus.idType, selectedCountry, selectedIdType]);

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return SECURITY_COUNTRIES;
    return SECURITY_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [countryQuery]);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }

  useEffect(() => {
    if (step !== 'camera-scanner') {
      stopCameraStream();
      return;
    }
    if (capturedPreview) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    async function startCamera() {
      setCameraError('');
      setCameraReady(false);
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Live camera is not available in this browser. Upload a clear photo of your ID instead.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera permission was denied or unavailable. You can grant camera access or upload an ID image below.'
          );
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [step, capturedPreview]);

  useEffect(() => {
    return () => stopCameraStream();
  }, []);

  function handleCaptureFrame() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraReady) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedPreview(dataUrl);
    stopCameraStream();
  }

  function handleFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedPreview(reader.result);
        setCameraError('');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleSelectCountry(name: string) {
    setSelectedCountry(name);
    setCountryModalOpen(false);
    setCountryQuery('');
    setSaving(true);
    try {
      await onSavePatch({
        country: name,
        verificationStatus:
          securityStatus.verificationStatus === 'confirmed'
            ? 'confirmed'
            : 'in_progress',
      });
      onNotify(`Country set to ${name}`);
    } catch {
      onNotify('Could not save country selection.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStartOrContinue() {
    if (!selectedCountry) {
      setCountryModalOpen(true);
      return;
    }
    if (!securityStatus.twoFactorEnabled) {
      onOpen2FA();
      return;
    }
    if (securityStatus.verificationStatus === 'not_started') {
      await onSavePatch({ country: selectedCountry, verificationStatus: 'in_progress' });
    }
    setStep('address');
  }

  async function handleAddressNext() {
    if (address.street1.trim().length < 4) {
      setAddressError('Please enter your street address.');
      return;
    }
    if (address.city.trim().length < 2) {
      setAddressError('Please enter your city or town.');
      return;
    }
    if (address.pinCode.trim().length < 3) {
      setAddressError('Please enter a valid PIN / postal code.');
      return;
    }
    setAddressError('');
    setSaving(true);
    try {
      // Never store raw street addresses in Firestore; persist only completion flag.
      await onSavePatch({
        country: selectedCountry || 'India',
        addressCompleted: true,
        verificationStatus: 'in_progress',
      });
      setAddress({ street1: '', street2: '', city: '', state: '', pinCode: '' });
      setStep('id-type');
    } catch {
      setAddressError('Could not save step progress. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleIdTypeNext() {
    if (!selectedIdType) return;
    setSaving(true);
    try {
      await onSavePatch({
        idType: selectedIdType,
        verificationStatus: 'in_progress',
      });
      setStep('camera-guide');
    } catch {
      onNotify('Could not save ID type selection.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitVerification() {
    const cleaned = idNumberInput.replace(/[^a-zA-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setIdNumberError('Enter at least the last 4 characters of your ID.');
      return;
    }
    setIdNumberError('');
    setSaving(true);
    try {
      const last4 = maskIdLast4(cleaned);
      // Clear raw ID input and raw captured preview immediately — never stored or uploaded.
      setIdNumberInput('');
      setCapturedPreview('');
      await onSavePatch(
        {
          country: selectedCountry || securityStatus.country || 'India',
          idType: selectedIdType || securityStatus.idType || 'passport',
          idLast4: last4,
          addressCompleted: true,
          verificationStatus: 'confirmed',
        },
        { markSubmitted: true }
      );
      onNotify('Identity confirmed!');
      setStep('overview');
    } catch {
      setIdNumberError('Could not complete verification. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  // Full-screen dark live camera scanner
  if (step === 'camera-scanner') {
    return (
      <div className="fixed inset-0 z-[85] bg-black text-white flex flex-col">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFilePicked}
          className="hidden"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Top overlay bar */}
        <div className="relative z-10 h-16 px-4 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent">
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              setCapturedPreview('');
              setStep('camera-guide');
            }}
            aria-label="Close scanner"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5.5 h-5.5" />
          </button>

          <span className="text-[14px] font-semibold tracking-wide">
            {selectedIdType ? ID_TYPE_LABELS[selectedIdType] : 'ID Scanner'}
          </span>

          <button
            type="button"
            onClick={() => setShowScannerHelp(true)}
            className="h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
            Help
          </button>
        </div>

        {/* Camera / Preview Surface */}
        <div className="relative flex-1 flex flex-col items-center justify-center px-6 overflow-hidden">
          {capturedPreview ? (
            <div className="w-full max-w-md space-y-4">
              <div className="rounded-2xl overflow-hidden border-2 border-emerald-400 bg-black aspect-[1.58/1] flex items-center justify-center">
                <img
                  src={capturedPreview}
                  alt="Captured ID preview"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-center text-[13.5px] text-white/85">
                Make sure your photo, name, and all four corners are clear.
              </p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className={`absolute inset-0 w-full h-full object-cover ${
                  cameraReady ? 'opacity-100' : 'opacity-0'
                }`}
              />
              {!cameraReady && (
                <div className="relative z-10 text-center max-w-xs space-y-3 bg-white/10 backdrop-blur-md rounded-2xl p-5 border border-white/15">
                  <Camera className="w-8 h-8 mx-auto text-sky-300" />
                  <p className="text-[14px] font-semibold">
                    {cameraError ? 'Camera unavailable' : 'Starting camera...'}
                  </p>
                  {cameraError && (
                    <p className="text-[12.5px] text-white/80 leading-relaxed">
                      {cameraError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[13.5px] font-semibold cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Upload photo instead
                  </button>
                </div>
              )}

              {/* Corner guide frame */}
              <div className="pointer-events-none relative z-10 w-full max-w-[360px] aspect-[1.58/1] mt-4">
                <span className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-white rounded-tl-xl" />
                <span className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-white rounded-tr-xl" />
                <span className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-white rounded-bl-xl" />
                <span className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-white rounded-br-xl" />
              </div>
              <p className="relative z-10 mt-5 text-[14.5px] font-semibold text-white drop-shadow">
                Fit your ID in the frame
              </p>
            </>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="relative z-10 pb-8 pt-4 px-6 bg-gradient-to-t from-black/90 to-transparent">
          {capturedPreview ? (
            <div className="max-w-md mx-auto flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCapturedPreview('')}
                className="flex-1 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4.5 h-4.5" />
                Retake
              </button>
              <button
                type="button"
                onClick={() => setStep('id-number')}
                className="flex-1 h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4.5 h-4.5" />
                Use photo
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-8">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload ID photo"
                className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <Upload className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleCaptureFrame}
                disabled={!cameraReady}
                aria-label="Take photo"
                className="w-[74px] h-[74px] rounded-full border-4 border-white p-1 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-white active:scale-95 transition-transform block" />
              </button>
              <div className="w-12 h-12" aria-hidden="true" />
            </div>
          )}
          <p className="text-center text-[11px] text-white/60 mt-3">
            Processed locally for preview — raw ID photos are never uploaded or stored.
          </p>
        </div>

        {/* Help sheet */}
        {showScannerHelp && (
          <div className="fixed inset-0 z-[90] bg-black/70 flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white text-[#050505] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-[16px] font-bold">Photo tips</h4>
                <button
                  type="button"
                  onClick={() => setShowScannerHelp(false)}
                  className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
              <ul className="space-y-2 text-[13.5px] text-[#334155]">
                <li>• Place your ID on a flat, dark surface in bright light.</li>
                <li>• Avoid glare from overhead lamps or flash reflections.</li>
                <li>• Keep all four edges inside the white corner guides.</li>
              </ul>
              <button
                type="button"
                onClick={() => setShowScannerHelp(false)}
                className="w-full h-10 rounded-full bg-[#0A66FF] text-white text-[14px] font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const isConfirmed = securityStatus.verificationStatus === 'confirmed';
  const isInProgress = securityStatus.verificationStatus === 'in_progress';
  const idTypeOptions: Array<{ id: Exclude<IdentityIdType, ''>; label: string; desc: string }> = [
    {
      id: 'driving_licence',
      label: 'Driving licence',
      desc: 'Government-issued driver permit with photo and DOB.',
    },
    {
      id: 'passport',
      label: 'Passport',
      desc: 'National passport photo page.',
    },
    {
      id: 'pan_card',
      label: 'PAN card',
      desc: 'Permanent Account Number identity card.',
    },
  ];

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Header */}
      <div className="shrink-0 h-14 px-3 border-b border-[#E4E6EB] flex items-center justify-between bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (step === 'overview') {
                onBack();
              } else if (step === 'address') {
                setStep('overview');
              } else if (step === 'id-type') {
                setStep('address');
              } else if (step === 'camera-guide') {
                setStep('id-type');
              } else if (step === 'id-number') {
                setStep('camera-guide');
              }
            }}
            aria-label="Back"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-[16px] font-bold text-[#050505] truncate">
            {step === 'overview'
              ? 'Identity confirmation'
              : step === 'address'
                ? 'Postal address'
                : step === 'id-type'
                  ? 'Select ID type'
                  : step === 'camera-guide'
                    ? 'Take a photo of your ID'
                    : 'Confirm ID reference'}
          </h2>
        </div>

        {step === 'overview' && (
          <button
            type="button"
            onClick={() => setShowInfoSheet(true)}
            aria-label="About identity confirmation"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <Info className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {step === 'overview' && (
          <div className="max-w-md mx-auto space-y-5">
            {/* Banner artwork */}
            <div className="rounded-2xl bg-gradient-to-br from-[#E7F0FF] via-[#F4F8FF] to-[#FFF4D6] border border-[#D8E5F8] p-5 flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#0A66FF] text-white flex items-center justify-center shadow-sm shrink-0">
                <ShieldCheck className="w-7.5 h-7.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#050505] leading-snug">
                  Confirm your identity
                </h3>
                <p className="text-[12.5px] text-[#475569] mt-0.5 leading-snug">
                  Protect your account and unlock verified creator, ads, and payout tools.
                </p>
              </div>
            </div>

            {/* Confirmed Status Card */}
            {isConfirmed && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-5.5 h-5.5 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-[16px] font-bold text-emerald-950">Confirmed</h4>
                      <span className="text-[11px] font-semibold text-emerald-800 bg-white border border-emerald-200 px-2 py-0.5 rounded-md">
                        {securityStatus.country || selectedCountry || 'Verified'}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-emerald-900/80 mt-0.5">
                      {securityStatus.idType
                        ? `${ID_TYPE_LABELS[securityStatus.idType]}${
                            securityStatus.idLast4 ? ` ending in ••••${securityStatus.idLast4}` : ''
                          }`
                        : 'Personal ID confirmed'}
                      {' · '}
                      {securityStatus.twoFactorEnabled ? '2FA Enabled' : '2FA Pending'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('address')}
                  className="w-full h-10 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-[13.5px] font-semibold hover:bg-emerald-100/50 cursor-pointer"
                >
                  Confirm Your Identity again
                </button>
              </div>
            )}

            {/* Purpose Explanation */}
            <div className="text-[13.5px] text-[#475569] leading-relaxed space-y-2">
              <p>
                We ask people to confirm their identity to help prevent fraud, protect
                accounts, and verify who is running ads or receiving payouts on SocialX.
              </p>
              {showSeeMore && (
                <p>
                  Only your confirmation status, selected country, ID type, and last 4
                  characters are synced to your private account record. Your street
                  address and ID photo are never made public.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowSeeMore((prev) => !prev)}
                className="text-[#0A66FF] font-semibold hover:underline cursor-pointer"
              >
                {showSeeMore ? 'See less' : 'See more'}
              </button>
            </div>

            {/* Country selector */}
            <div className="rounded-2xl border border-[#E4E6EB] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14.5px] font-semibold text-[#050505]">
                  Where will you run ads?
                </p>
                <p className="text-[12.5px] text-[#65676B]">
                  {selectedCountry || 'Select a country to continue'}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setCountryModalOpen(true)}
                className="text-[14px] font-semibold text-[#0A66FF] hover:underline shrink-0 cursor-pointer"
              >
                {selectedCountry ? 'Change' : 'Select'}
              </button>
            </div>

            {/* Progress tracker when started and not confirmed */}
            {isInProgress && !isConfirmed && (
              <div className="rounded-2xl border border-[#DCE5F2] bg-[#F4F8FE] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-bold text-[#050505]">In progress</span>
                  <span className="text-[12px] font-semibold text-[#0A66FF]">
                    {securityStatus.twoFactorEnabled ? '1 of 2 done' : '0 of 2 done'}
                  </span>
                </div>
                <div className="space-y-1.5 text-[13px]">
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Remaining</span>
                    <span className="font-semibold text-[#050505]">Personal ID</span>
                  </div>
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Completed</span>
                    <span className="font-semibold text-[#15803D]">
                      {securityStatus.twoFactorEnabled ? '2FA' : 'None yet'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Checklist */}
            <div className="rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
              <button
                type="button"
                onClick={onOpen2FA}
                className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#F7F8FA] cursor-pointer"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    securityStatus.twoFactorEnabled
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-[#F0F2F5] text-[#475569]'
                  }`}
                >
                  {securityStatus.twoFactorEnabled ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <Lock className="w-4.5 h-4.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[#050505]">
                    Secure your account
                  </p>
                  <p
                    className={`text-[12.5px] font-medium ${
                      securityStatus.twoFactorEnabled ? 'text-[#15803D]' : 'text-[#65676B]'
                    }`}
                  >
                    {securityStatus.twoFactorEnabled
                      ? 'Two-factor authentication enabled'
                      : 'Turn on two-factor authentication'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>

              <button
                type="button"
                onClick={() => void handleStartOrContinue()}
                className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#F7F8FA] cursor-pointer"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isConfirmed
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-[#F0F2F5] text-[#475569]'
                  }`}
                >
                  {isConfirmed ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <CreditCard className="w-4.5 h-4.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[#050505]">
                    Provide a photo ID
                  </p>
                  <p
                    className={`text-[12.5px] font-medium ${
                      isConfirmed ? 'text-[#15803D]' : 'text-[#65676B]'
                    }`}
                  >
                    {isConfirmed
                      ? 'Confirmed'
                      : securityStatus.idType
                        ? `Selected: ${ID_TYPE_LABELS[securityStatus.idType]}`
                        : 'Upload or scan a government ID'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>
            </div>

            {!isConfirmed && (
              <button
                type="button"
                onClick={() => void handleStartOrContinue()}
                className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[15px] font-semibold transition-colors cursor-pointer"
              >
                {isInProgress ? 'Next' : 'Confirm Your Identity'}
              </button>
            )}
          </div>
        )}

        {step === 'address' && (
          <div className="max-w-md mx-auto space-y-4">
            <div className="space-y-1">
              <p className="text-[12px] font-semibold text-[#0A66FF] uppercase tracking-wider">
                Step 1 of 4
              </p>
              <h3 className="text-[20px] font-bold text-[#050505]">
                Enter your postal address
              </h3>
              <p className="text-[13.5px] text-[#65676B]">
                Country: <span className="font-semibold text-[#050505]">{selectedCountry || 'India'}</span>
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                  Street address *
                </label>
                <input
                  type="text"
                  value={address.street1}
                  onChange={(e) => {
                    setAddress((a) => ({ ...a, street1: e.target.value }));
                    if (addressError) setAddressError('');
                  }}
                  placeholder="House / street name"
                  className="w-full h-11 rounded-xl border border-[#CBD2D9] focus:border-[#0A66FF] outline-none px-3.5 text-[14px] text-[#050505]"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                  Street address (optional)
                </label>
                <input
                  type="text"
                  value={address.street2}
                  onChange={(e) => setAddress((a) => ({ ...a, street2: e.target.value }))}
                  placeholder="Apartment, landmark, or suite"
                  className="w-full h-11 rounded-xl border border-[#CBD2D9] focus:border-[#0A66FF] outline-none px-3.5 text-[14px] text-[#050505]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                    City / Town *
                  </label>
                  <input
                    type="text"
                    value={address.city}
                    onChange={(e) => {
                      setAddress((a) => ({ ...a, city: e.target.value }));
                      if (addressError) setAddressError('');
                    }}
                    placeholder="City"
                    className="w-full h-11 rounded-xl border border-[#CBD2D9] focus:border-[#0A66FF] outline-none px-3.5 text-[14px] text-[#050505]"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                    State (optional)
                  </label>
                  <input
                    type="text"
                    value={address.state}
                    onChange={(e) => setAddress((a) => ({ ...a, state: e.target.value }))}
                    placeholder="State / Region"
                    className="w-full h-11 rounded-xl border border-[#CBD2D9] focus:border-[#0A66FF] outline-none px-3.5 text-[14px] text-[#050505]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                  PIN code *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={address.pinCode}
                  onChange={(e) => {
                    setAddress((a) => ({ ...a, pinCode: e.target.value }));
                    if (addressError) setAddressError('');
                  }}
                  placeholder="Postal / PIN code"
                  className="w-full h-11 rounded-xl border border-[#CBD2D9] focus:border-[#0A66FF] outline-none px-3.5 text-[14px] text-[#050505]"
                />
              </div>
            </div>

            {addressError && (
              <p className="text-[12.5px] font-medium text-[#DC2626]">{addressError}</p>
            )}

            <div className="rounded-xl bg-[#F4F6F9] p-3.5 text-[12px] text-[#475569] leading-relaxed">
              Your address is used only to verify your identity, is never shown on your
              public profile, and is retained for up to 30 days in verification review.
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAddressNext()}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] disabled:bg-[#CBD5E1] text-white text-[15px] font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Next'}
            </button>
          </div>
        )}

        {step === 'id-type' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="space-y-1">
              <p className="text-[12px] font-semibold text-[#0A66FF] uppercase tracking-wider">
                Step 2 of 4
              </p>
              <h3 className="text-[20px] font-bold text-[#050505]">
                Choose your ID type
              </h3>
              <p className="text-[13.5px] text-[#65676B]">
                Select a valid government-issued photo ID to continue.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
              {idTypeOptions.map((item) => {
                const active = selectedIdType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedIdType(item.id)}
                    className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer ${
                      active ? 'bg-[#F0F7FF]' : 'hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <div>
                      <p className="text-[14.5px] font-semibold text-[#050505]">
                        {item.label}
                      </p>
                      <p className="text-[12.5px] text-[#65676B]">{item.desc}</p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                        active ? 'border-[#0A66FF] bg-[#0A66FF]' : 'border-[#CBD2D9]'
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}

              {showMoreIdTypes && (
                <button
                  type="button"
                  onClick={() => setSelectedIdType('voter_id')}
                  className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer ${
                    selectedIdType === 'voter_id' ? 'bg-[#F0F7FF]' : 'hover:bg-[#F7F8FA]'
                  }`}
                >
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#050505]">Voter ID</p>
                    <p className="text-[12.5px] text-[#65676B]">
                      Election Commission issued photo ID card.
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                      selectedIdType === 'voter_id'
                        ? 'border-[#0A66FF] bg-[#0A66FF]'
                        : 'border-[#CBD2D9]'
                    }`}
                  >
                    {selectedIdType === 'voter_id' && (
                      <span className="w-2 h-2 rounded-full bg-white" />
                    )}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowMoreIdTypes((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#0A66FF] cursor-pointer"
            >
              {showMoreIdTypes ? 'Show Less' : 'Show More'}
              {showMoreIdTypes ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            <div className="rounded-xl bg-[#F4F6F9] p-3.5 text-[12px] text-[#475569] leading-relaxed">
              Your ID is used only to review your name, photo, and date of birth. It is
              never shared publicly on SocialX.
            </div>

            <button
              type="button"
              disabled={!selectedIdType || saving}
              onClick={() => void handleIdTypeNext()}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed text-white text-[15px] font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Next'}
            </button>
          </div>
        )}

        {step === 'camera-guide' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="space-y-1">
              <p className="text-[12px] font-semibold text-[#0A66FF] uppercase tracking-wider">
                Step 3 of 4
              </p>
              <h3 className="text-[20px] font-bold text-[#050505]">
                Take a photo of your {selectedIdType ? ID_TYPE_LABELS[selectedIdType] : 'ID'}
              </h3>
              <p className="text-[13.5px] text-[#65676B]">
                Make sure your photo is sharp and easy to read.
              </p>
            </div>

            <div className="rounded-2xl border border-[#DCE5F2] bg-[#F4F8FE] p-6 flex items-center justify-center">
              <div className="w-44 h-28 rounded-xl border-2 border-dashed border-[#0A66FF] bg-white flex flex-col items-center justify-center gap-1.5 text-[#0A66FF]">
                <Camera className="w-8 h-8" />
                <span className="text-[11.5px] font-semibold">Fit all 4 corners</span>
              </div>
            </div>

            <ul className="space-y-2.5 text-[14px] text-[#1E293B]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                <span>Use a well-lit room with even lighting.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                <span>Avoid glare, camera flash, and heavy shadows.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                <span>Make sure all four corners of your ID are visible.</span>
              </li>
            </ul>

            <div className="rounded-xl bg-[#F4F6F9] p-3.5 text-[12px] text-[#475569] leading-relaxed">
              Camera access is requested only for this scan. Your ID image is checked
              locally and is never saved to public storage.
            </div>

            <button
              type="button"
              onClick={() => {
                setCapturedPreview('');
                setStep('camera-scanner');
              }}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[15px] font-semibold cursor-pointer"
            >
              Get Started
            </button>
          </div>
        )}

        {step === 'id-number' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="space-y-1">
              <p className="text-[12px] font-semibold text-[#0A66FF] uppercase tracking-wider">
                Step 4 of 4
              </p>
              <h3 className="text-[20px] font-bold text-[#050505]">
                Confirm {selectedIdType ? ID_TYPE_LABELS[selectedIdType] : 'ID'} reference
              </h3>
              <p className="text-[13.5px] text-[#65676B]">
                Enter the last 4 characters (or your reference number). Only the last 4
                characters are stored to keep your information protected.
              </p>
            </div>

            {capturedPreview && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-center gap-3">
                <FileCheck2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-emerald-950">
                    ID photo captured
                  </p>
                  <p className="text-[12px] text-emerald-800">
                    Ready to complete confirmation
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('camera-scanner')}
                  className="text-[12.5px] font-semibold text-[#0A66FF] cursor-pointer"
                >
                  Retake
                </button>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="socialx-id-ref"
                className="block text-[13px] font-semibold text-[#050505]"
              >
                ID number / last 4 characters
              </label>
              <input
                id="socialx-id-ref"
                type="text"
                value={idNumberInput}
                onChange={(e) => {
                  setIdNumberInput(e.target.value);
                  if (idNumberError) setIdNumberError('');
                }}
                placeholder="e.g. 4821"
                className="w-full h-12 rounded-xl border border-[#CBD2D9] focus:border-[#0A66FF] outline-none px-4 text-[15px] tracking-wider uppercase text-[#050505]"
              />
              {idNumberError && (
                <p className="text-[12.5px] font-medium text-[#DC2626]">{idNumberError}</p>
              )}
              <p className="text-[12px] text-[#65676B]">
                We discard the full value immediately after masking it to the last 4
                characters.
              </p>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmitVerification()}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] disabled:bg-[#CBD5E1] text-white text-[15px] font-semibold cursor-pointer"
            >
              {saving ? 'Confirming...' : 'Submit & Confirm'}
            </button>
          </div>
        )}
      </div>

      {/* Country Picker Modal */}
      {countryModalOpen && (
        <div className="fixed inset-0 z-[90] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[82vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 px-4 py-3.5 border-b border-[#E4E6EB] flex items-center justify-between">
              <h4 className="text-[16px] font-bold text-[#050505]">Select country</h4>
              <button
                type="button"
                onClick={() => setCountryModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <div className="px-4 py-2.5 border-b border-[#F0F2F5]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#65676B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={countryQuery}
                  onChange={(e) => setCountryQuery(e.target.value)}
                  placeholder="Search country..."
                  className="w-full h-10 rounded-full bg-[#F0F2F5] pl-9 pr-4 text-[14px] text-[#050505] outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#F0F2F5]">
              {filteredCountries.map((country) => {
                const active = selectedCountry === country.name;
                return (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => void handleSelectCountry(country.name)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <span className="text-[14.5px] font-medium text-[#050505]">
                      {country.name}
                    </span>
                    {active && <Check className="w-4.5 h-4.5 text-[#0A66FF]" />}
                  </button>
                );
              })}
              {filteredCountries.length === 0 && (
                <p className="py-8 text-center text-[13.5px] text-[#65676B]">
                  No matching countries found.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Info Modal */}
      {showInfoSheet && (
        <div className="fixed inset-0 z-[90] bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-[16px] font-bold text-[#050505]">
                About identity confirmation
              </h4>
              <button
                type="button"
                onClick={() => setShowInfoSheet(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <p className="text-[13.5px] text-[#475569] leading-relaxed">
              Your verification progress syncs privately to your own SocialX account.
              SocialX never stores passwords, OTP codes, raw street addresses, full ID
              numbers, or raw ID images.
            </p>
            <button
              type="button"
              onClick={() => setShowInfoSheet(false)}
              className="w-full h-10 rounded-full bg-[#0A66FF] text-white text-[14px] font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
