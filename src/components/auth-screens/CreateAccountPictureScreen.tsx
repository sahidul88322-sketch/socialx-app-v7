import { type ChangeEvent, useRef, useState } from 'react';
import { Camera, User } from 'lucide-react';
import { uploadImageToCloudinary } from '../../lib/cloudinary';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountPictureScreenProps {
  displayName: string;
  currentPhotoURL: string;
  skipLabel: string;
  onSavePicture: (photoURL: string) => Promise<void>;
  onSkip: () => void;
  onBack: () => void;
}

export function CreateAccountPictureScreen({
  displayName,
  currentPhotoURL,
  skipLabel,
  onSavePicture,
  onSkip,
  onBack,
}: CreateAccountPictureScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewURL, setPreviewURL] = useState(currentPhotoURL);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file.');
      return;
    }
    setError(null);
    setSelectedFile(file);
    const localUrl = URL.createObjectURL(file);
    setPreviewURL(localUrl);
  }

  async function handleSave() {
    if (!selectedFile) {
      fileInputRef.current?.click();
      return;
    }
    setUploading(true);
    setProgress(0);
    setError(null);
    try {
      const result = await uploadImageToCloudinary(selectedFile, (pct) => setProgress(pct));
      await onSavePicture(result.secure_url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload your profile picture. You can add one later in your Profile.'
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <OnboardingStepShell
      step={7}
      totalSteps={7}
      title="Add a profile picture"
      subtitle="Add a profile picture so that your friends know it's you. Everyone will be able to see your picture."
      onBack={onBack}
    >
      <div className="flex flex-col items-center">
        <div className="relative my-6">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Choose profile picture"
            className="w-40 h-40 rounded-full overflow-hidden bg-[#F0F2F5] border-4 border-white shadow-lg ring-1 ring-[#D8DCE3] flex items-center justify-center cursor-pointer"
          >
            {previewURL ? (
              <img
                src={previewURL}
                alt={displayName || 'Profile preview'}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-20 h-20 text-[#94A3B8]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Upload photo"
            className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1877F2] hover:bg-[#1463CC] text-white flex items-center justify-center shadow-md cursor-pointer"
          >
            <Camera className="w-5 h-5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {displayName && (
          <p className="mb-6 text-[18px] font-bold text-[#050505] text-center">
            {displayName}
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="w-full mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700 leading-relaxed"
          >
            {error}
          </div>
        )}

        <div className="w-full space-y-3">
          <button
            type="button"
            disabled={uploading}
            onClick={() => void handleSave()}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-60 text-white text-[16px] font-semibold transition-colors cursor-pointer"
          >
            {uploading
              ? `Uploading${progress > 0 ? ` ${progress}%` : '...'}`
              : selectedFile
              ? 'Save & Continue'
              : 'Add picture'}
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={onSkip}
            className="w-full h-11 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] disabled:opacity-60 text-[#050505] text-[15px] font-semibold transition-colors cursor-pointer"
          >
            {skipLabel}
          </button>
        </div>
      </div>
    </OnboardingStepShell>
  );
}
