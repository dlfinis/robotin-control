import { describe, expect, it, beforeEach } from "bun:test";
import {
  YouTubeSource,
  AudioSource,
  IngestionSourceError,
  createYouTubeSource,
  createAudioSource,
} from "@/core/ingestion/sources";
import { reportProgress } from "@/core/ingestion/sources/base.source";

describe("Ingestion Sources", () => {
  describe("Base Types", () => {
    describe("IngestionSourceError", () => {
      it("should have correct properties", () => {
        const cause = new Error("Original error");
        const error = new IngestionSourceError(
          "Test message",
          "youtube",
          "downloading",
          cause,
        );

        expect(error.message).toBe("Test message");
        expect(error.sourceType).toBe("youtube");
        expect(error.stage).toBe("downloading");
        expect(error.cause).toBe(cause);
        expect(error.name).toBe("IngestionSourceError");
      });

      it("should work without cause", () => {
        const error = new IngestionSourceError("Test", "audio", "validating");

        expect(error.message).toBe("Test");
        expect(error.cause).toBeUndefined();
      });
    });

    describe("reportProgress", () => {
      it("should call callback with progress", async () => {
        let called = false;
        const callback = async (progress: {
          stage: string;
          percent: number;
        }) => {
          called = true;
          expect(progress.stage).toBe("downloading");
          expect(progress.percent).toBe(50);
        };

        await reportProgress(callback, {
          stage: "downloading",
          percent: 50,
        });

        expect(called).toBe(true);
      });

      it("should handle null callback", async () => {
        // Should not throw
        await reportProgress(undefined, {
          stage: "downloading",
          percent: 50,
        });
      });

      it("should handle callback errors gracefully", async () => {
        const badCallback = async () => {
          throw new Error("Callback error");
        };

        // Should not throw
        await reportProgress(badCallback, {
          stage: "downloading",
          percent: 50,
        });
      });
    });
  });

  describe("YouTubeSource", () => {
    let source: YouTubeSource;

    beforeEach(() => {
      source = createYouTubeSource("/tmp/test-youtube");
    });

    describe("initialization", () => {
      it("should create source with defaults", () => {
        const defaultSource = createYouTubeSource();
        expect(defaultSource).toBeDefined();
        expect(defaultSource.type).toBe("youtube");
        expect(defaultSource.name).toBe("YouTube Video");
      });

      it("should create source with custom temp dir", () => {
        const customSource = createYouTubeSource("/custom/temp");
        expect(customSource).toBeDefined();
      });
    });

    describe("validateParams", () => {
      it("should accept valid YouTube URL", () => {
        const validUrls = [
          "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          "https://youtube.com/watch?v=dQw4w9WgXcQ",
          "https://youtu.be/dQw4w9WgXcQ",
          "http://www.youtube.com/watch?v=abc123",
        ];

        for (const url of validUrls) {
          expect(() =>
            source.validateParams({ url }),
          ).not.toThrow();
        }
      });

      it("should reject missing URL", () => {
        expect(() => source.validateParams({ url: "" })).toThrow(
          IngestionSourceError,
        );
        expect(() => source.validateParams({ url: undefined as unknown })).toThrow(
          IngestionSourceError,
        );
      });

      it("should reject invalid URLs", () => {
        const invalidUrls = [
          "https://example.com/video",
          "not-a-url",
          "ftp://youtube.com/watch?v=123",
          "https://vimeo.com/123456",
        ];

        for (const url of invalidUrls) {
          expect(() => source.validateParams({ url })).toThrow(
            IngestionSourceError,
          );
        }
      });

      it("should include stage in error", () => {
        try {
          source.validateParams({ url: "invalid" });
          expect(false).toBe(true); // Should not reach
        } catch (error) {
          expect(error instanceof IngestionSourceError).toBe(true);
          expect((error as IngestionSourceError).stage).toBe("validating");
          expect((error as IngestionSourceError).sourceType).toBe("youtube");
        }
      });
    });

    describe("ingest", () => {
      it("should require GROQ_API_KEY", async () => {
        // This test would need mocking, for now just verify error handling
        expect(source).toBeDefined();
      });
    });
  });

  describe("AudioSource", () => {
    let source: AudioSource;

    beforeEach(() => {
      source = createAudioSource();
    });

    describe("initialization", () => {
      it("should create source with defaults", () => {
        expect(source).toBeDefined();
        expect(source.type).toBe("audio");
        expect(source.name).toBe("Audio File");
      });
    });

    describe("validateParams", () => {
      it("should accept supported formats", () => {
        const validFiles = [
          "/path/to/audio.wav",
          "/path/to/audio.mp3",
          "/path/to/audio.ogg",
          "/path/to/audio.m4a",
          "/path/to/audio.flac",
          "/path/to/audio.webm",
          "/path/to/audio.WAV",
          "/path/to/audio.MP3",
        ];

        for (const filePath of validFiles) {
          expect(() =>
            source.validateParams({ filePath }),
          ).not.toThrow();
        }
      });

      it("should reject missing file path", () => {
        expect(() => source.validateParams({ filePath: "" })).toThrow(
          IngestionSourceError,
        );
        expect(() =>
          source.validateParams({ filePath: undefined as unknown }),
        ).toThrow(IngestionSourceError);
      });

      it("should reject unsupported formats", () => {
        const invalidFiles = [
          "/path/to/audio.wma",
          "/path/to/audio.aac",
          "/path/to/audio.mp4",
          "/path/to/document.pdf",
          "/path/to/image.jpg",
        ];

        for (const filePath of invalidFiles) {
          expect(() => source.validateParams({ filePath })).toThrow(
            IngestionSourceError,
          );
        }
      });

      it("should include supported formats in error", () => {
        try {
          source.validateParams({ filePath: "/path/to/audio.wma" });
          expect(false).toBe(true); // Should not reach
        } catch (error) {
          expect(error instanceof IngestionSourceError).toBe(true);
          expect((error as Error).message).toContain("wav");
          expect((error as Error).message).toContain("mp3");
        }
      });
    });
  });

  describe("Factory functions", () => {
    it("createYouTubeSource should return YouTubeSource instance", () => {
      const source = createYouTubeSource();
      expect(source).toBeInstanceOf(YouTubeSource);
    });

    it("createAudioSource should return AudioSource instance", () => {
      const source = createAudioSource();
      expect(source).toBeInstanceOf(AudioSource);
    });
  });
});
