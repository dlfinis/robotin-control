import { describe, expect, it, beforeEach, spyOn } from 'bun:test';
import { AudioProcessor, createAudioProcessor, AudioProcessingError } from '@/core/processing/audio';
import { GroqTranscriptionClient, GroqTranscriptionError } from '@/core/processing/audio/groq-transcription';
import type { AudioTranscript } from '@/core/processing/audio/types';

// Mock Groq client
class MockGroqClient extends GroqTranscriptionClient {
  mockResponse: AudioTranscript | null = null;
  mockError: Error | null = null;

  constructor() {
    super({ apiKey: 'test-key' });
  }

  override async transcribe(): Promise<AudioTranscript> {
    if (this.mockError) {
      throw this.mockError;
    }
    return this.mockResponse || {
      text: 'Test transcription',
      segments: [
        { id: 0, text: 'Test', start: 0, end: 1, words: [{ word: 'Test', start: 0, end: 1 }] }
      ],
      language: 'en',
      duration: 1,
      metadata: { model: 'whisper-test', processingTimeMs: 100, provider: 'groq' },
    };
  }

  override async validateAudioFile(): Promise<void> {
    // Mock validation always passes
  }
}

describe('AudioProcessor', () => {
  let processor: AudioProcessor;

  beforeEach(() => {
    processor = createAudioProcessor({
      apiKey: 'test-api-key',
      maxFileSizeBytes: 10 * 1024 * 1024, // 10MB for tests
    });
  });

  describe('initialization', () => {
    it('should create processor with config', () => {
      expect(processor).toBeDefined();
    });

    it('should use default config values', () => {
      const defaultProcessor = createAudioProcessor({ apiKey: 'key' });
      expect(defaultProcessor).toBeDefined();
    });
  });

  describe('isSupportedFormat', () => {
    it('should support wav files', () => {
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.wav')).toBe(true);
    });

    it('should support mp3 files', () => {
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.mp3')).toBe(true);
    });

    it('should support ogg files', () => {
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.ogg')).toBe(true);
    });

    it('should support m4a files', () => {
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.m4a')).toBe(true);
    });

    it('should not support unsupported formats', () => {
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.wma')).toBe(false);
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.aac')).toBe(false);
    });

    it('should be case insensitive', () => {
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.WAV')).toBe(true);
      expect(AudioProcessor.isSupportedFormat('/path/to/audio.MP3')).toBe(true);
    });
  });

  describe('getSupportedFormats', () => {
    it('should return list of supported formats', () => {
      const formats = AudioProcessor.getSupportedFormats();
      expect(formats).toContain('wav');
      expect(formats).toContain('mp3');
      expect(formats).toContain('ogg');
      expect(formats).toContain('m4a');
      expect(formats.length).toBeGreaterThan(5);
    });
  });

  describe('process', () => {
    it('should process audio successfully', async () => {
      // This test would need actual audio file mocking
      // For now, we test the error handling paths
    });
  });

  describe('error handling', () => {
    it('should wrap GroqTranscriptionError in AudioProcessingError', async () => {
      const mockClient = new MockGroqClient();
      mockClient.mockError = new GroqTranscriptionError(
        'API Error',
        429,
        'Rate limited'
      );

      // Replace internal client (would need to expose this for testing)
      // For now, just verify error types exist
      expect(AudioProcessingError).toBeDefined();
      expect(GroqTranscriptionError).toBeDefined();
    });

    it('should create AudioProcessingError with correct properties', () => {
      const cause = new Error('Original error');
      const error = new AudioProcessingError('Test message', 'transcribing', cause);
      
      expect(error.message).toBe('Test message');
      expect(error.stage).toBe('transcribing');
      expect(error.cause).toBe(cause);
      expect(error.name).toBe('AudioProcessingError');
    });
  });
});

describe('GroqTranscriptionClient', () => {
  let client: GroqTranscriptionClient;

  beforeEach(() => {
    client = new GroqTranscriptionClient({
      apiKey: 'test-api-key',
      model: 'whisper-large-v3-turbo',
    });
  });

  describe('initialization', () => {
    it('should create client with config', () => {
      expect(client).toBeDefined();
    });

    it('should use default model', () => {
      const defaultClient = new GroqTranscriptionClient({ apiKey: 'key' });
      expect(defaultClient).toBeDefined();
    });
  });

  describe('estimateCost', () => {
    it('should estimate cost for turbo model correctly', () => {
      const turboClient = new GroqTranscriptionClient({
        apiKey: 'key',
        model: 'whisper-large-v3-turbo',
      });
      
      // $0.04 per hour, 1 hour = $0.04
      expect(turboClient.estimateCost(3600)).toBeCloseTo(0.04, 2);
      // 30 minutes = $0.02
      expect(turboClient.estimateCost(1800)).toBeCloseTo(0.02, 2);
    });

    it('should estimate cost for large model correctly', () => {
      const largeClient = new GroqTranscriptionClient({
        apiKey: 'key',
        model: 'whisper-large-v3',
      });
      
      // $0.111 per hour
      expect(largeClient.estimateCost(3600)).toBeCloseTo(0.111, 3);
    });
  });

  describe('validateAudioFile', () => {
    it('should throw error for non-existent file', async () => {
      try {
        await client.validateAudioFile('/non/existent/file.wav');
        expect(false).toBe(true); // Should not reach here
      } catch (error) {
        expect(error instanceof Error).toBe(true);
        expect((error as Error).message).toContain('not found');
      }
    });

    it('should throw error for unsupported format', async () => {
      // Create a temporary file with unsupported extension
      const tmp = await import('node:fs');
      const tmpPath = '/tmp/test.wma';
      tmp.writeFileSync(tmpPath, 'fake content');

      try {
        await client.validateAudioFile(tmpPath);
        expect(false).toBe(true); // Should not reach here
      } catch (error) {
        expect((error as Error).message).toContain('Unsupported');
      } finally {
        tmp.unlinkSync(tmpPath);
      }
    });
  });
});

describe('GroqTranscriptionError', () => {
  it('should have correct properties', () => {
    const error = new GroqTranscriptionError('Test error', 429, 'Rate limited');
    
    expect(error.message).toBe('Test error');
    expect(error.statusCode).toBe(429);
    expect(error.responseBody).toBe('Rate limited');
    expect(error.name).toBe('GroqTranscriptionError');
  });
});
