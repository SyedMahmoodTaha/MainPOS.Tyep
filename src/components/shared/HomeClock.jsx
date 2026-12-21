import { useEffect, useState } from "react";

const formatDate = (date) => [
    String(date.getDate()).padStart(2, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    date.getFullYear(),
].join("-");

const HomeClock = () => {
    const [currentTime, setCurrentTime] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setCurrentTime(new Date()), 1_000);
        return () => window.clearInterval(timer);
    }, []);

    return (
        <div className="flex flex-col sm:items-end">
            <time className="text-3xl font-semibold tabular-nums tracking-wider text-text-2 sm:text-4xl" dateTime={currentTime.toISOString()}>
                {currentTime.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: true,
                })}
            </time>
            <time className="mt-1 text-sm font-medium tracking-wider text-text-3" dateTime={currentTime.toISOString()}>
                {formatDate(currentTime)}
            </time>
        </div>
    );
};

export default HomeClock;
