const LoadingSkeleton = ({ label = "Loading", rows = 3, className = "" }) => (
    <div role="status" aria-busy="true" aria-label={label} className={`space-y-3 ${className}`}>
        {Array.from({ length: rows }, (_, index) => (
            <div key={index} aria-hidden="true" className="flex items-center gap-3">
                <span className="size-9 shrink-0 rounded-full bg-surface-2" />
                <span className="h-4 flex-1 rounded bg-surface-2" />
                <span className="h-4 w-16 rounded bg-surface-2" />
            </div>
        ))}
    </div>
);

export default LoadingSkeleton;
