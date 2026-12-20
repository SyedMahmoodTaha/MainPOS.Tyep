const isDevelopment = import.meta.env.DEV;
const metricsKey = "__TYEP_PERF_METRICS__";
let measureSequence = 0;
let firstInteractiveRecorded = false;

const recordMetric = (name, duration) => {
    const metric = {
        name,
        durationMs: Number(duration.toFixed(2)),
        recordedAt: new Date().toISOString(),
    };
    const metrics = window[metricsKey] || (window[metricsKey] = []);
    metrics.push(metric);
    if (metrics.length > 100) metrics.splice(0, metrics.length - 100);
    console.info(`[Tyep perf] ${name}: ${metric.durationMs} ms`);
};

export const recordFirstInteractive = () => {
    if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("tyep-first-interactive"));
    }
    if (!isDevelopment || firstInteractiveRecorded) return;
    firstInteractiveRecorded = true;
    const endMark = "tyep-perf:first-interactive";
    performance.mark(endMark);
    const measure = performance.measure(
        "cold-start-to-first-interactive",
        { start: 0, end: performance.now() },
    );
    recordMetric("cold-start-to-first-interactive", measure.duration);
    performance.clearMarks(endMark);
    performance.clearMeasures("cold-start-to-first-interactive");
};

export const measureNextPaint = (name) => {
    if (!isDevelopment) return;
    const sequence = measureSequence++;
    const startMark = `tyep-perf:${name}:${sequence}:start`;
    const endMark = `tyep-perf:${name}:${sequence}:end`;
    performance.mark(startMark);
    requestAnimationFrame(() => requestAnimationFrame(() => {
        performance.mark(endMark);
        const measure = performance.measure(name, startMark, endMark);
        recordMetric(name, measure.duration);
        performance.clearMarks(startMark);
        performance.clearMarks(endMark);
        performance.clearMeasures(name);
    }));
};
