import { useEffect, useState } from 'react';
import { Sprout } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackSrc?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  fallbackSrc,
  loading = 'lazy',
  fetchPriority = 'auto',
}: SafeImageProps) {
  const [stage, setStage] = useState<'primary' | 'retry' | 'fallback' | 'error'>('primary');

  useEffect(() => {
    setStage('primary');
  }, [src, fallbackSrc]);

  const trimmedSrc = (src ?? '').trim();
  const trimmedFallback = (fallbackSrc ?? '').trim();
  const canRetryHttp = /^https?:\/\//i.test(trimmedSrc);

  const activeSrc =
    stage === 'primary'
      ? trimmedSrc
      : stage === 'retry'
      ? `${trimmedSrc}${trimmedSrc.includes('?') ? '&' : '?'}r=1`
      : stage === 'fallback'
      ? trimmedFallback
      : '';

  if (!activeSrc || stage === 'error') {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#E8F3EC] to-[#EFF2EC] text-[#1E6B43] p-6 text-center ${className}`}
      >
        <Sprout className="w-8 h-8 mb-2 opacity-70" />
        <span className="text-xs font-medium text-[#526056]">{fallbackLabel || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => {
        if (stage === 'primary' && canRetryHttp) {
          setStage('retry');
        } else if (stage !== 'fallback' && trimmedFallback && trimmedFallback !== trimmedSrc) {
          setStage('fallback');
        } else {
          setStage('error');
        }
      }}
      className={className}
    />
  );
}
