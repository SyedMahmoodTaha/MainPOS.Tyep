import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomeClock from "../../src/components/shared/HomeClock";

describe("HomeClock", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("shows a seconds-precision time on the Home screen", () => {
        const currentTime = new Date(2026, 11, 20, 14, 56, 31);
        vi.useFakeTimers();
        vi.setSystemTime(currentTime);

        const markup = renderToStaticMarkup(createElement(HomeClock));
        const expectedTime = currentTime.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
        });

        expect(markup).toContain(`>${expectedTime}</time>`);
        expect(markup).toContain(`dateTime="${currentTime.toISOString()}"`);
    });
});
