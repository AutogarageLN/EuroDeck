export function EuropePreviewSvg() {
  return (
    <figure className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-[12px]">
        <span className="font-medium text-[var(--text-primary)]">
          Europa · open ritten &amp; transporteurs
        </span>
        <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
          Voorbeeld
        </span>
      </div>

      <div className="relative bg-[var(--bg-canvas)] p-3 sm:p-4">
        <svg
          viewBox="0 0 640 400"
          role="img"
          aria-label="Voorbeeldkaart van Europa met een paar voorbeeldritten"
          className="block h-auto w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        >
          {/* Subtiel coördinatenraster */}
          <g stroke="var(--border-subtle)" strokeWidth="0.75" opacity="0.45">
            <line x1="0" y1="80" x2="640" y2="80" />
            <line x1="0" y1="160" x2="640" y2="160" />
            <line x1="0" y1="240" x2="640" y2="240" />
            <line x1="0" y1="320" x2="640" y2="320" />
            <line x1="128" y1="0" x2="128" y2="400" />
            <line x1="256" y1="0" x2="256" y2="400" />
            <line x1="384" y1="0" x2="384" y2="400" />
            <line x1="512" y1="0" x2="512" y2="400" />
          </g>

          {/* Gestileerde Europese landmassa (vast SVG-silhouet, geen externe kaartdienst) */}
          <g
            fill="var(--bg-surface)"
            stroke="var(--border-subtle)"
            strokeWidth="1.25"
            strokeLinejoin="round"
          >
            {/* Vasteland West- & Centraal-Europa */}
            <path d="M 148 164 L 184 148 L 222 132 L 266 108 L 314 96 L 352 84 L 402 82 L 456 88 L 518 78 L 574 86 L 608 118 L 604 176 L 566 226 L 512 246 L 468 272 L 424 270 L 386 294 L 398 344 L 378 362 L 352 332 L 330 288 L 298 286 L 266 302 L 224 294 L 194 316 L 144 334 L 96 318 L 106 266 L 128 242 L 102 214 L 118 184 Z" />
            {/* VK / Groot-Brittannië */}
            <path d="M 118 74 L 146 88 L 160 132 L 142 154 L 108 150 L 100 120 L 112 96 Z" />
            {/* Denemarken / Zuid-Scandinavië */}
            <path d="M 314 34 L 354 30 L 368 62 L 334 72 L 312 62 Z" />
          </g>

          {/* Verzonnen voorbeeldroutes */}
          <g fill="none" strokeLinecap="round">
            {/* Route 1: München -> Utrecht */}
            <path
              d="M 392 238 Q 326 196 254 146"
              stroke="var(--text-primary)"
              strokeWidth="2"
              strokeDasharray="5 5"
              opacity="0.85"
            />
            {/* Route 2: Antwerpen -> Eindhoven */}
            <path
              d="M 226 178 Q 246 168 264 166"
              stroke="var(--status-available)"
              strokeWidth="2"
              strokeDasharray="4 4"
            />
            {/* Route 3: Poznań -> Venlo */}
            <path
              d="M 484 134 Q 388 142 282 170"
              stroke="var(--text-secondary)"
              strokeWidth="1.75"
              strokeDasharray="5 5"
              opacity="0.75"
            />
            {/* Route 4: Lyon -> Brussel */}
            <path
              d="M 232 278 Q 222 230 226 190"
              stroke="var(--text-secondary)"
              strokeWidth="1.75"
              strokeDasharray="5 5"
              opacity="0.75"
            />
          </g>

          {/* Knooppunten & voorbeeldbadges */}
          {/* Utrecht */}
          <g transform="translate(254, 146)">
            <circle r="5" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="2" />
            <g transform="translate(-88, -32)">
              <rect
                width="98"
                height="24"
                rx="6"
                fill="var(--bg-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <circle cx="12" cy="12" r="3" fill="var(--status-available)" />
              <text
                x="22"
                y="16"
                fill="var(--text-primary)"
                fontSize="11"
                fontWeight="600"
                fontFamily="Inter, system-ui, sans-serif"
              >
                Utrecht · 2 vrij
              </text>
            </g>
          </g>

          {/* München */}
          <g transform="translate(392, 238)">
            <circle r="5" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="2" />
            <g transform="translate(10, -12)">
              <rect
                width="110"
                height="24"
                rx="6"
                fill="var(--bg-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x="10"
                y="16"
                fill="var(--text-primary)"
                fontSize="11"
                fontWeight="600"
                fontFamily="Inter, system-ui, sans-serif"
              >
                München · 3 ritten
              </text>
            </g>
          </g>

          {/* Antwerpen */}
          <g transform="translate(226, 178)">
            <circle r="4.5" fill="var(--status-available)" stroke="var(--bg-surface)" strokeWidth="1.5" />
            <g transform="translate(-108, 10)">
              <rect
                width="110"
                height="24"
                rx="6"
                fill="var(--bg-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x="10"
                y="16"
                fill="var(--text-primary)"
                fontSize="11"
                fontWeight="600"
                fontFamily="Inter, system-ui, sans-serif"
              >
                Antwerpen · 1 rit
              </text>
            </g>
          </g>

          {/* Poznań */}
          <g transform="translate(484, 134)">
            <circle r="4.5" fill="var(--bg-surface)" stroke="var(--text-secondary)" strokeWidth="2" />
            <g transform="translate(-62, -32)">
              <rect
                width="106"
                height="24"
                rx="6"
                fill="var(--bg-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <circle cx="12" cy="12" r="3" fill="var(--status-available)" />
              <text
                x="22"
                y="16"
                fill="var(--text-primary)"
                fontSize="11"
                fontWeight="600"
                fontFamily="Inter, system-ui, sans-serif"
              >
                Poznań · 4 vrij
              </text>
            </g>
          </g>

          {/* Lyon */}
          <g transform="translate(232, 278)">
            <circle r="4.5" fill="var(--bg-surface)" stroke="var(--text-secondary)" strokeWidth="2" />
            <g transform="translate(10, -10)">
              <rect
                width="96"
                height="24"
                rx="6"
                fill="var(--bg-elevated)"
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x="10"
                y="16"
                fill="var(--text-primary)"
                fontSize="11"
                fontWeight="600"
                fontFamily="Inter, system-ui, sans-serif"
              >
                Lyon · 2 ritten
              </text>
            </g>
          </g>
        </svg>

        {/* Compacte voorbeeld-ritkaarten onder de SVG */}
        <div className="mt-3 grid gap-2 sm:grid-cols-2 text-[12px]">
          <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <div>
              <div className="font-medium text-[var(--text-primary)]">
                München → Utrecht
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Personenauto · rijdend
              </div>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              Op bod
            </span>
          </div>
          <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <div>
              <div className="font-medium text-[var(--text-primary)]">
                Antwerpen → Eindhoven
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Personenauto · rijdend
              </div>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              Vaste prijs
            </span>
          </div>
        </div>
      </div>

      <figcaption className="border-t border-[var(--border-subtle)] px-4 py-2 text-[11px] text-[var(--text-secondary)]">
        Voorbeeld
      </figcaption>
    </figure>
  );
}
