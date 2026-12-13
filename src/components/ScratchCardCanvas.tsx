import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, Gift, Sparkles } from 'lucide-react';
import { ScratchCard } from '../shared/types';
import { formatHoursMinutesFromMinutes, formatLocalDateTime } from '../utils/format';
import { playTone } from '../utils/sound';

interface ScratchCardCanvasProps {
  card: ScratchCard;
  soundEnabled: boolean;
  onScratched: (cardId: string) => Promise<void>;
  onRedeem: (cardId: string) => Promise<void>;
}

export const ScratchCardCanvas: React.FC<ScratchCardCanvasProps> = ({
  card,
  soundEnabled,
  onScratched,
  onRedeem,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const revealedRef = useRef(Boolean(card.scratchedAtMs));
  const [revealed, setRevealed] = useState(Boolean(card.scratchedAtMs));
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const isAlreadyScratched = Boolean(card.scratchedAtMs);
    revealedRef.current = isAlreadyScratched;
    setRevealed(isAlreadyScratched);
    setFadingOut(false);
  }, [card.id, card.scratchedAtMs]);

  useEffect(() => {
    if (revealed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#27243D');
    grad.addColorStop(0.5, '#3E3669');
    grad.addColorStop(1, '#232036');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle diagonal shimmer lines
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.10)';
    ctx.lineWidth = 2;
    for (let i = -h; i < w + h; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }

    // Center seal text
    ctx.fillStyle = '#E9E5FF';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`MILESTONE #${card.milestoneNumber} · ${card.requiredHours}H`, w / 2, h / 2 - 8);
    ctx.fillStyle = '#B7ACEF';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText('Click & drag to scratch and reveal your reward', w / 2, h / 2 + 16);
  }, [card.id, card.milestoneNumber, card.requiredHours, revealed]);

  const checkPercentAndReveal = () => {
    if (revealedRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    const step = 16; // sample every 4th pixel for speed
    let totalSampled = 0;
    for (let i = 3; i < img.length; i += step) {
      totalSampled++;
      if (img[i] < 128) cleared++;
    }

    if (totalSampled > 0 && cleared / totalSampled >= 0.48) {
      revealedRef.current = true;
      setFadingOut(true);
      playTone('reveal', soundEnabled);
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#9D8DF1', '#C4B5FD', '#34D399', '#FBBF24'],
      });
      setTimeout(async () => {
        setRevealed(true);
        await onScratched(card.id);
      }, 320);
    }
  };

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
  };

  return (
    <div className="relative bg-[#151924] border border-[#2A3142] rounded-2xl overflow-hidden shadow-lg">
      {/* Revealed Reward Layer */}
      <div className="p-6 min-h-[210px] flex flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#9D8DF1]/15 border border-[#9D8DF1]/30 text-[#9D8DF1] text-[11px] font-medium">
            <Sparkles className="w-3 h-3" />
            {card.rewardCategory}
          </span>
          <span className="text-xs font-mono text-[#8A94A6]">
            {card.requiredHours}h Milestone (#{card.milestoneNumber})
          </span>
        </div>

        <div className="my-4">
          <div className="flex items-center gap-2 text-lg font-semibold text-white">
            <Gift className="w-5 h-5 text-[#9D8DF1] shrink-0" />
            <span>{card.rewardTitle}</span>
          </div>
          <p className="text-xs text-[#8A94A6] mt-1.5 leading-relaxed">{card.rewardDescription}</p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#222836]">
          <span className="text-xs font-mono text-white">
            Duration: {formatHoursMinutesFromMinutes(card.rewardDurationMinutes)}
          </span>

          {card.redeemedAtMs ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#34D399] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Redeemed {formatLocalDateTime(card.redeemedAtMs)}
            </span>
          ) : revealed ? (
            <button
              onClick={() => onRedeem(card.id)}
              className="px-3.5 py-1.5 rounded-lg bg-[#34D399]/15 hover:bg-[#34D399]/25 border border-[#34D399]/35 text-[#34D399] text-xs font-semibold transition-colors"
            >
              Redeem Reward
            </button>
          ) : null}
        </div>
      </div>

      {/* Scratch Foil Overlay */}
      {!revealed && (
        <canvas
          ref={canvasRef}
          width={480}
          height={220}
          onMouseDown={(e) => {
            isDrawingRef.current = true;
            scratchAt(e.clientX, e.clientY);
          }}
          onMouseMove={(e) => {
            if (!isDrawingRef.current) return;
            scratchAt(e.clientX, e.clientY);
          }}
          onMouseUp={() => {
            if (isDrawingRef.current) {
              isDrawingRef.current = false;
              checkPercentAndReveal();
            }
          }}
          onMouseLeave={() => {
            if (isDrawingRef.current) {
              isDrawingRef.current = false;
              checkPercentAndReveal();
            }
          }}
          onTouchStart={(e) => {
            isDrawingRef.current = true;
            const t = e.touches[0];
            if (t) scratchAt(t.clientX, t.clientY);
          }}
          onTouchMove={(e) => {
            if (!isDrawingRef.current) return;
            const t = e.touches[0];
            if (t) scratchAt(t.clientX, t.clientY);
          }}
          onTouchEnd={() => {
            if (isDrawingRef.current) {
              isDrawingRef.current = false;
              checkPercentAndReveal();
            }
          }}
          className={`absolute inset-0 w-full h-full cursor-crosshair select-none transition-opacity duration-300 ${
            fadingOut ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}
    </div>
  );
};
