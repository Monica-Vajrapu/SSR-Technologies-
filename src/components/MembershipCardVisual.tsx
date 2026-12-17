import { useState } from 'react';
import { Download, RotateCw, User } from 'lucide-react';
import { MEMBER_COURSE_DISCOUNT_PERCENT, type Membership } from '../../shared/types';
import { formatDateShort } from '../lib/api';
import { BrandMark, SSR_LOGO_URL } from './BrandMark';

interface MembershipCardVisualProps {
  membership: Pick<
    Membership,
    'membershipCode' | 'holderName' | 'purchaseDate' | 'validUntil' | 'remainingHours' | 'totalHours' | 'studentType'
  >;
  allowDownload?: boolean;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function computeBarcodeBars(code: string): number[] {
  const bars: number[] = [2, 1, 2, 1];
  for (let i = 0; i < code.length; i++) {
    const ch = code.charCodeAt(i);
    bars.push(((ch >> 4) & 3) + 1);
    bars.push(((ch >> 2) & 1) + 1);
    bars.push((ch & 3) + 1);
    bars.push(1);
  }
  bars.push(2, 1, 2);
  return bars;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function MembershipCardVisual({
  membership,
  allowDownload = true,
}: MembershipCardVisualProps) {
  const [flipped, setFlipped] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const bars = computeBarcodeBars(membership.membershipCode);
  const totalBarUnits = bars.reduce((sum, w) => sum + w, 0);

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      const logoImg = await loadImage(SSR_LOGO_URL);

      const canvas = document.createElement('canvas');
      const W = 1120;
      const cardW = 1000;
      const cardH = 630;
      const pad = 60;
      const gap = 56;
      const H = pad * 2 + cardH * 2 + gap;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(0, 0, W, H);

      const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      };

      // ================= FRONT CARD =================
      ctx.save();
      drawRoundedRect(pad, pad, cardW, cardH, 24);
      ctx.fillStyle = '#FCFBF7';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();
      ctx.clip();

      // Clean white institutional top band for the uploaded SSR Technologies logo
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(pad, pad, cardW, 136);

      // Brand teal-to-emerald accent stripe under header
      const grad = ctx.createLinearGradient(pad, 0, pad + cardW, 0);
      grad.addColorStop(0, '#4ADE80');
      grad.addColorStop(0.5, '#0891B2');
      grad.addColorStop(1, '#1E3A8A');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, pad + 136, cardW, 6);

      // Draw uploaded SSR Technologies logo on Front Header
      if (logoImg && logoImg.naturalWidth > 0) {
        const targetH = 88;
        const targetW = (logoImg.naturalWidth / logoImg.naturalHeight) * targetH;
        ctx.drawImage(logoImg, pad + 38, pad + 24, targetW, targetH);
      } else {
        ctx.fillStyle = '#0891B2';
        ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('SSR Technologies', pad + 44, pad + 82);
      }

      // Header right title
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('COMPUTER LAB MEMBERSHIP CARD', pad + cardW - 44, pad + 64);
      ctx.fillStyle = '#0E7490';
      ctx.font = '600 16px "IBM Plex Mono", monospace';
      ctx.fillText(
        `${MEMBER_COURSE_DISCOUNT_PERCENT}% COURSE DISCOUNT · 30 FREE LAB HRS`,
        pad + cardW - 44,
        pad + 96
      );
      ctx.textAlign = 'left';

      // Photo Placeholder Frame
      const px = pad + 44;
      const py = pad + 182;
      const pw = 210;
      const ph = 260;
      drawRoundedRect(px, py, pw, ph, 14);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + 104, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getInitials(membership.holderName), px + pw / 2, py + 116);
      ctx.fillStyle = '#475569';
      ctx.font = '500 15px "DM Sans", sans-serif';
      ctx.fillText('MEMBER PHOTO', px + pw / 2, py + 228);
      ctx.textAlign = 'left';

      // Member Details
      const dx = pad + 295;
      ctx.fillStyle = '#64748B';
      ctx.font = '600 16px "DM Sans", sans-serif';
      ctx.fillText('MEMBER ID', dx, pad + 208);
      ctx.fillStyle = '#1E3A8A';
      ctx.font = '700 34px "IBM Plex Mono", monospace';
      ctx.fillText(membership.membershipCode, dx, pad + 250);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 16px "DM Sans", sans-serif';
      ctx.fillText('CARDHOLDER NAME', dx, pad + 308);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(membership.holderName, dx, pad + 350);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.fillText('ISSUED', dx, pad + 410);
      ctx.fillText('VALID THRU', dx + 220, pad + 410);
      ctx.fillText('LAB HOURS LEFT', dx + 440, pad + 410);

      ctx.fillStyle = '#0F172A';
      ctx.font = '600 22px "IBM Plex Mono", monospace';
      ctx.fillText(formatDateShort(membership.purchaseDate), dx, pad + 442);
      ctx.fillText(formatDateShort(membership.validUntil), dx + 220, pad + 442);
      ctx.fillStyle = '#047857';
      ctx.fillText(
        `${membership.remainingHours} / ${membership.totalHours} hrs`,
        dx + 440,
        pad + 442
      );

      // Bottom footer line on front
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad + 44, pad + cardH - 86);
      ctx.lineTo(pad + cardW - 44, pad + cardH - 86);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '500 16px "DM Sans", sans-serif';
      ctx.fillText(
        `SSR Technologies · Entitles holder to ${MEMBER_COURSE_DISCOUNT_PERCENT}% course fee discount & 30 lab hours (courses paid separately)`,
        pad + 44,
        pad + cardH - 42
      );
      ctx.restore();

      // ================= BACK CARD =================
      const by = pad + cardH + gap;
      ctx.save();
      drawRoundedRect(pad, by, cardW, cardH, 24);
      ctx.fillStyle = '#FCFBF7';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();
      ctx.clip();

      // Magnetic stripe
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(pad, by + 44, cardW, 84);

      // Terms heading & rules
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('MEMBERSHIP BENEFITS & COMPUTER LAB TERMS', pad + 48, by + 186);

      ctx.fillStyle = '#334155';
      ctx.font = '400 18px "DM Sans", sans-serif';
      const rules = [
        `1. Active membership applies a ${MEMBER_COURSE_DISCOUNT_PERCENT}% discount on course fees (₹500 card does not make courses free).`,
        '2. Includes 30 complimentary workstation hours across SSR Technologies campus computer labs.',
        '3. Non-transferable and valid for 12 months from date of issue. Scan barcode at desk to log hours.',
        '4. If found, return to SSR Technologies, Ameerpet Campus, Hyderabad — +91 40 2374 8800.',
      ];
      rules.forEach((line, i) => {
        ctx.fillText(line, pad + 48, by + 230 + i * 36);
      });

      // Barcode area
      const bcX = pad + 48;
      const bcY = by + 404;
      const bcW = 460;
      const bcH = 110;
      drawRoundedRect(bcX, bcY, bcW, bcH, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();

      let cursor = bcX + 24;
      const unitW = (bcW - 48) / totalBarUnits;
      bars.forEach((u, idx) => {
        if (idx % 2 === 0) {
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(cursor, bcY + 16, Math.max(1.5, u * unitW), 58);
        }
        cursor += u * unitW;
      });
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(membership.membershipCode, bcX + bcW / 2, bcY + 98);
      ctx.textAlign = 'left';

      // Registrar signature area
      const sigX = pad + 580;
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sigX, by + 474);
      ctx.lineTo(pad + cardW - 48, by + 474);
      ctx.stroke();

      ctx.fillStyle = '#1E3A8A';
      ctx.font = 'italic 600 24px Georgia, serif';
      ctx.fillText('S. Raghavendra Rao', sigX + 12, by + 460);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 16px "DM Sans", sans-serif';
      ctx.fillText('Authorized Registrar · SSR Technologies', sigX, by + 504);

      ctx.fillStyle = '#475569';
      ctx.font = '500 15px "IBM Plex Mono", monospace';
      ctx.fillText('support@ssrtechnologies.in   ·   www.ssrtechnologies.in', pad + 48, by + cardH - 36);
      ctx.restore();

      const link = document.createElement('a');
      link.download = `${membership.membershipCode}-SSR-Membership-Card.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Interactive 3D Flippable Card */}
      <div className="perspective-1000 w-full max-w-[540px] mx-auto">
        <div
          className={`relative w-full aspect-[1.586/1] preserve-3d transition-transform duration-500 ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* ================= FRONT FACE ================= */}
          <div className="absolute inset-0 backface-hidden rounded-2xl overflow-hidden border border-slate-300 bg-[#FCFBF7] shadow-sm flex flex-col justify-between">
            {/* Institutional Header Band with User's Uploaded Logo */}
            <div className="bg-white px-4 sm:px-5 py-3 border-b-[3px] border-cyan-600 flex items-center justify-between gap-3">
              <BrandMark height={34} />
              <div className="text-right min-w-0">
                <p className="font-display text-[11px] sm:text-xs font-bold text-slate-900 tracking-tight truncate">
                  Computer Lab Membership
                </p>
                <p className="font-mono text-[9px] sm:text-[10px] font-semibold text-cyan-800 whitespace-nowrap">
                  {MEMBER_COURSE_DISCOUNT_PERCENT}% Course Discount · 30 Hrs
                </p>
              </div>
            </div>

            {/* Card Body */}
            <div className="flex-1 px-5 py-3.5 grid grid-cols-12 gap-4 items-center">
              {/* Photo Placeholder */}
              <div className="col-span-4 flex flex-col items-center">
                <div className="w-full aspect-[4/5] rounded-lg border border-slate-300 bg-slate-100 flex flex-col items-center justify-center p-2 text-center">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-indigo-900 text-white flex items-center justify-center font-display font-bold text-sm sm:text-base">
                    {getInitials(membership.holderName) || <User className="w-5 h-5" />}
                  </div>
                  <span className="mt-2 text-[9px] sm:text-[10px] font-medium text-slate-500 tracking-wide">
                    PHOTO ID
                  </span>
                </div>
              </div>

              {/* Member Identity & Validity */}
              <div className="col-span-8 space-y-2 min-w-0">
                <div>
                  <p className="text-[10px] font-medium text-slate-500">Member ID</p>
                  <p className="font-mono text-base sm:text-lg font-semibold text-indigo-950 tracking-tight tabular-nums">
                    {membership.membershipCode}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-medium text-slate-500">Cardholder</p>
                  <p className="font-display text-base sm:text-lg font-bold text-slate-950 truncate">
                    {membership.holderName}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <div>
                    <p className="text-[10px] font-medium text-slate-500">Valid Thru</p>
                    <p className="font-mono text-xs sm:text-sm font-medium text-slate-900 tabular-nums">
                      {formatDateShort(membership.validUntil)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium text-slate-500">Free Lab Hours</p>
                    <p className="font-mono text-xs sm:text-sm font-semibold text-emerald-800 tabular-nums">
                      {membership.remainingHours} / {membership.totalHours} hrs
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Card Footer */}
            <div className="px-5 py-2 border-t border-slate-200/80 bg-slate-50/70 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-500">
              <span>Issued {formatDateShort(membership.purchaseDate)}</span>
              <span className="capitalize">
                {membership.studentType ? `${membership.studentType} Student` : 'Verified Member'}
              </span>
            </div>
          </div>

          {/* ================= BACK FACE ================= */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl overflow-hidden border border-slate-300 bg-[#FCFBF7] shadow-sm flex flex-col justify-between">
            {/* Magnetic Stripe */}
            <div className="pt-4">
              <div className="h-9 sm:h-10 w-full bg-slate-900" />
            </div>

            {/* Rules & Terms */}
            <div className="px-5 py-2.5 space-y-1.5">
              <p className="font-display text-[11px] sm:text-xs font-bold text-slate-900">
                Membership Benefits &amp; Computer Lab Terms
              </p>
              <ul className="space-y-1 text-[10px] sm:text-[11px] text-slate-600 leading-snug">
                <li>
                  • Applies a {MEMBER_COURSE_DISCOUNT_PERCENT}% discount on course fees (₹500 card
                  does not make courses free).
                </li>
                <li>• Includes 30 complimentary campus computer lab hours (1-year validity).</li>
                <li>• Non-transferable. Scan barcode at SSR Technologies lab desk to log hours.</li>
              </ul>
            </div>

            {/* Barcode & Authorized Signature */}
            <div className="px-5 pb-4 pt-1 flex items-end justify-between gap-4">
              <div className="bg-white border border-slate-200 rounded-md px-2.5 py-1.5 flex-1 max-w-[230px]">
                <svg
                  viewBox={`0 0 ${totalBarUnits * 3} 32`}
                  className="w-full h-7"
                  role="img"
                  aria-label={`Membership barcode ${membership.membershipCode}`}
                >
                  {(() => {
                    let x = 0;
                    return bars.map((u, idx) => {
                      const rectX = x;
                      x += u * 3;
                      if (idx % 2 === 1) return null;
                      return (
                        <rect
                          key={`${idx}-${rectX}`}
                          x={rectX}
                          y={0}
                          width={u * 3}
                          height={32}
                          fill="#0F172A"
                        />
                      );
                    });
                  })()}
                </svg>
                <p className="font-mono text-[10px] text-center text-slate-800 mt-0.5 tracking-widest">
                  {membership.membershipCode}
                </p>
              </div>

              <div className="text-right shrink-0">
                <p className="font-serif italic text-xs sm:text-sm text-indigo-950">
                  S. Raghavendra Rao
                </p>
                <div className="w-32 border-t border-slate-400 mt-0.5 pt-0.5">
                  <p className="text-[9px] sm:text-[10px] text-slate-500">
                    Authorized Registrar
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCw className="w-4 h-4" aria-hidden="true" />
          {flipped ? 'Show Front Side' : 'Flip to Back Side'}
        </button>

        {allowDownload && (
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            {downloading ? 'Preparing PNG...' : 'Download Front & Back (PNG)'}
          </button>
        )}
      </div>
    </div>
  );
}
