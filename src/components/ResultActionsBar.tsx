import {
  Check,
  Copy,
  Download,
  FileDown,
  Pause,
  Play,
  Share2,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AllergenAlertItem, ExplainableScoreResult, ProductAnalysis } from '../types/ingredient';
import { downloadProductPdfReport } from '../utils/pdfReport';
import { GeneratedShareCard, generateResultShareCard } from '../utils/shareCard';
import { Button, Modal, Toast } from './ui';

interface ResultActionsBarProps {
  product: ProductAnalysis;
  scoreResult: ExplainableScoreResult;
  alerts: AllergenAlertItem[];
}

export function ResultActionsBar({ product, scoreResult, alerts }: ResultActionsBarProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.slice(0, 2) || 'en';

  const [shareCard, setShareCard] = useState<GeneratedShareCard | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [speechState, setSpeechState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [product.id]);

  const [pdfExporting, setPdfExporting] = useState(false);

  const handleDownloadPdf = async () => {
    if (pdfExporting) return;
    setPdfExporting(true);
    try {
      await downloadProductPdfReport(product, scoreResult, alerts);
    } finally {
      setPdfExporting(false);
    }
  };

  const handleShare = async () => {
    try {
      const card = await generateResultShareCard(product, scoreResult.score, alerts, {
        manufacturedOn: t('packDates.manufacturedOn'),
        expiryDate: t('packDates.expiryDate'),
        calculatedTag: t('packDates.calculatedTag'),
        notFoundHint: t('packDates.notFoundHint'),
      });
      setShareCard(card);

      const file = new File([card.blob], card.filename, { type: 'image/png' });
      const shareUrl = `${window.location.origin}/result/${encodeURIComponent(product.id)}`;
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
        await nav.share({
          title: `${product.name} — ${scoreResult.score}/100 | LabelSense`,
          text: `${product.name} scored ${scoreResult.score}/100 on LabelSense.`,
          url: shareUrl,
          files: [file],
        });
        return;
      }

      setShareModalOpen(true);
    } catch {
      setShareModalOpen(true);
    }
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/result/${encodeURIComponent(product.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const buildSpeechScript = () => {
    const alertSentence =
      alerts.length > 0
        ? lang === 'hi'
          ? `चेतावनी: आपकी प्रोफ़ाइल के अनुसार ${alerts.map((a) => a.key).join(', ')} मिला है।`
          : lang === 'mr'
            ? `इशारा: तुमच्या प्रोफाइलनुसार ${alerts.map((a) => a.key).join(', ')} आढळले आहे.`
            : `Alert: conflicts found for ${alerts.map((a) => a.key).join(', ')}.`
        : lang === 'hi'
          ? 'आपकी प्रोफ़ाइल के अनुसार कोई एलर्जी टकराव नहीं मिला।'
          : lang === 'mr'
            ? 'तुमच्या प्रोफाइलशी कोणतीही अ‍ॅलर्जी विसंगती आढळली नाही.'
            : 'No allergen conflicts with your saved profile.';

    if (lang === 'hi') {
      return `${product.name}। स्वास्थ्य स्कोर 100 में से ${scoreResult.score}। ${product.summary} ${alertSentence}`;
    }
    if (lang === 'mr') {
      return `${product.name}. आरोग्य स्कोअर 100 पैकी ${scoreResult.score}. ${product.summary} ${alertSentence}`;
    }
    return `${product.name} by ${product.brand}. Health score is ${scoreResult.score} out of 100. ${product.summary} ${alertSentence}`;
  };

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice(t('result.speechUnsupported'));
      return;
    }
    const synth = window.speechSynthesis;

    if (speechState === 'playing') {
      synth.pause();
      setSpeechState('paused');
      return;
    }
    if (speechState === 'paused') {
      synth.resume();
      setSpeechState('playing');
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(buildSpeechScript());
    utterance.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
    utterance.rate = 0.98;
    utterance.onend = () => setSpeechState('idle');
    utterance.onerror = () => {
      setSpeechState('idle');
      setSpeechNotice(t('result.speechUnsupported'));
    };

    setSpeechNotice(null);
    setSpeechState('playing');
    synth.speak(utterance);
  };

  const handleStopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState('idle');
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={handleToggleSpeech}>
          {speechState === 'playing' ? (
            <Pause className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
          ) : speechState === 'paused' ? (
            <Play className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>
            {speechState === 'playing'
              ? t('result.pauseAloudBtn')
              : speechState === 'paused'
                ? t('result.resumeAloudBtn')
                : t('result.readAloudBtn')}
          </span>
        </Button>

        {speechState !== 'idle' && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleStopSpeech}
            aria-label={t('result.stopAloudBtn')}
            className="w-9 px-0"
          >
            <Square className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        )}

        <Button variant="secondary" size="sm" onClick={handleDownloadPdf}>
          <FileDown className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
          <span>{t('result.downloadPdfBtn')}</span>
        </Button>

        <Button variant="gradient" size="sm" onClick={handleShare}>
          <Share2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{t('result.shareCardBtn')}</span>
        </Button>
      </div>

      <Toast
        message={speechNotice}
        tone="warning"
        onDismiss={() => setSpeechNotice(null)}
      />

      <Modal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title={t('result.shareModalTitle')}
        titleId="share-card-title"
        closeLabel={t('explainer.closeLabel')}
      >
        {shareCard && (
          <div className="overflow-hidden rounded-[16px] border border-border">
            <img
              src={shareCard.dataUrl}
              alt={`${product.name} share card`}
              className="w-full object-contain"
            />
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2.5">
          <Button variant="secondary" size="sm" onClick={handleCopyLink}>
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-safe" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{copiedLink ? t('result.linkCopied') : t('result.copyLinkBtn')}</span>
          </Button>

          {shareCard && (
            <a
              href={shareCard.dataUrl}
              download={shareCard.filename}
              className="bg-gradient-brand inline-flex h-9 items-center gap-1.5 rounded-[12px] px-4 text-xs font-semibold text-white shadow-[0_6px_18px_-6px_hsl(160_84%_39%/0.45)] transition-all hover:opacity-95 active:scale-[0.97]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('result.downloadCardBtn')}</span>
            </a>
          )}
        </div>
      </Modal>
    </>
  );
}
