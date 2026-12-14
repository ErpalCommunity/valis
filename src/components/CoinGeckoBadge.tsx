export function CoinGeckoBadge({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href="https://www.coingecko.com/en/api?utm_source=valis&utm_medium=referral"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 bg-[#121212] hover:bg-[#1A1A1A] px-2.5 py-1.5 text-xs font-semibold text-[#A0A09A] hover:text-[#F5F5F0] transition-colors"
    >
      <img
        src="/coingecko.png"
        alt="CoinGecko"
        width={16}
        height={16}
        className="w-4 h-4 object-contain shrink-0"
      />
      <span>{compact ? "CoinGecko API" : "Data provided by CoinGecko"}</span>
    </a>
  );
}
