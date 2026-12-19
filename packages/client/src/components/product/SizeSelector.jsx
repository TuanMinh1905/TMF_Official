export default function SizeSelector({ sizes, stock = {}, selected, onChange }) {
  const hasStockInfo = stock && Object.keys(stock).length > 0;

  return (
    <div className="flex flex-wrap gap-2 mt-2.5 mb-3">
      {sizes.map((s) => {
        const qty = hasStockInfo ? Number(stock[s] ?? 0) : null;
        const outOfStock = hasStockInfo && qty <= 0;

        return (
          <button
            key={s}
            type="button"
            disabled={outOfStock}
            onClick={() => !outOfStock && onChange(s)}
            className={`min-w-[48px] h-[42px] px-3 border text-sm transition-colors ${
              outOfStock
                ? 'border-[#e2dad2] text-[#b4a9a0] bg-[#f5f0eb] line-through cursor-not-allowed'
                : selected === s
                  ? 'bg-ink text-white border-ink'
                  : 'border-[#ccc] hover:border-ink'
            }`}
            title={hasStockInfo ? (outOfStock ? 'Hết hàng' : `Còn ${qty} sản phẩm`) : s}
          >
            {s}
          </button>
        );
      })}
    </div>
  );
}
