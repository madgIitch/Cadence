import { describe, expect, it, vi } from "vitest";
import { createReading, createReadingPublisher, presets } from "../lib/simulator";

const now = "2026-12-12T12:00:00Z";
const first = createReading(presets.Descansado, "first", now);
const last = createReading({ ...presets.Descansado, sleepMinutes: 0 }, "last", now);

describe("publicación del simulador", () => {
  it("agrupa los cambios hasta 150 ms y publica el valor final al soltar el control", async () => {
    vi.useFakeTimers();
    try {
      const publish = vi.fn(async () => {});
      const status = vi.fn();
      const publisher = createReadingPublisher(publish, status);
      publisher.change(first, true);
      await vi.advanceTimersByTimeAsync(149);
      expect(publish).not.toHaveBeenCalled();
      publisher.change(last, true);
      await vi.advanceTimersByTimeAsync(1);
      expect(publish).toHaveBeenLastCalledWith(last);

      publisher.change(first, true);
      publisher.finish();
      expect(publish).toHaveBeenLastCalledWith(first);
      await vi.advanceTimersByTimeAsync(150);
      expect(publish).toHaveBeenCalledTimes(2);
      expect(status).toHaveBeenLastCalledWith("confirmed");
    } finally {
      vi.useRealTimers();
    }
  });

  it("muestra el rechazo y reintenta con la misma lectura", async () => {
    const publish = vi.fn().mockRejectedValueOnce(new Error("rechazada")).mockResolvedValueOnce(undefined);
    const status = vi.fn();
    const publisher = createReadingPublisher(publish, status);
    publisher.change(first, false);
    await Promise.resolve();
    expect(status).toHaveBeenLastCalledWith("rejected");
    publisher.retry();
    expect(publish.mock.calls).toEqual([[first], [first]]);
    await Promise.resolve();
    expect(status).toHaveBeenLastCalledWith("confirmed");
  });

  it("descarta una edición sin enviar cuando cambia la cuenta", () => {
    const publish = vi.fn();
    const publisher = createReadingPublisher(publish, vi.fn());
    publisher.change(first, true);
    publisher.dispose();
    publisher.finish();
    publisher.retry();
    expect(publish).not.toHaveBeenCalled();
  });

  it("no presenta una edición nueva como confirmada al terminar una escritura anterior", async () => {
    let confirmFirst: (() => void) | undefined;
    const publish = vi.fn().mockImplementationOnce(() => new Promise<void>((resolve) => { confirmFirst = resolve; }));
    const status = vi.fn();
    const publisher = createReadingPublisher(publish, status);
    publisher.change(first, false);
    publisher.change(last, true);
    confirmFirst?.();
    await Promise.resolve();
    expect(status).toHaveBeenLastCalledWith("pending");
    publisher.dispose();
  });
});
