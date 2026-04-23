// Dynamic import to avoid load-time environment conflicts
let faceapi: any = null;

async function getFaceApi() {
  if (!faceapi) {
    try {
      // Ensure global process flags are set before the dynamic import
      // to steer tfjs/face-api away from Node-specific logic
        try {
          const win = window as any;
          if (!win.process) {
            Object.defineProperty(win, 'process', {
              value: { env: {}, browser: true },
              writable: true,
              configurable: true
            });
          } else {
            win.process.browser = true;
          }
        } catch (e) {}

        const module = await import('@vladmandic/face-api');
      faceapi = module;

      // In some bundle environments, we need to access the default export
      if (faceapi.default) {
        faceapi = faceapi.default;
      }

      // Explicitly tell the internal tfjs (if present) to stay in browser mode
      if (faceapi.tf && faceapi.tf.env) {
        try {
          faceapi.tf.env().set('IS_BROWSER', true);
          faceapi.tf.env().set('IS_NODE', false);
        } catch (e) {
          console.warn('TF env setup skipped');
        }
      }
      
      // Use monkeyPatch carefully. 
      // We check if fetch is already defined correctly in the env.
      if (faceapi.env && faceapi.env.monkeyPatch) {
        try {
          faceapi.env.monkeyPatch({
            // We use .bind(window) to ensure it's called on the window object
            fetch: window.fetch.bind(window),
            Canvas: window.HTMLCanvasElement,
            Image: window.HTMLImageElement,
            ImageData: window.ImageData,
            Video: window.HTMLVideoElement,
            createCanvasElement: () => document.createElement('canvas'),
            createImageElement: () => document.createElement('img')
          });
        } catch (monkeyErr) {
          console.warn('Face-api monkeyPatch partially failed, continuing...', monkeyErr);
        }
      }
    } catch (err) {
      console.error('Failed to load @vladmandic/face-api:', err);
      throw err;
    }
  }
  return faceapi;
}

// Model URL for @vladmandic/face-api
const MODEL_URL = 'https://cdn.jsdelivr.net/gh/vladmandic/face-api/model/';

export async function loadModels() {
  try {
    const api = await getFaceApi();
    
    // Ensure nets are available
    if (!api || !api.nets) {
      throw new Error('Face-api nets not initialized correctly');
    }

    await Promise.all([
      api.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      api.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      api.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
  } catch (error) {
    console.error('Error loading face-api models:', error);
    throw error;
  }
}

export async function getFaceDescriptor(video: HTMLVideoElement) {
  try {
    const api = await getFaceApi();
    if (!api) return null;

    const detection = await api
      .detectSingleFace(video)
      .withFaceLandmarks()
      .withFaceDescriptor();
    
    return detection ? detection.descriptor : null;
  } catch (error) {
    console.error('Error detecting face:', error);
    return null;
  }
}

export async function compareFaces(descriptor1: Float32Array, descriptor2: Float32Array) {
  try {
    const api = await getFaceApi();
    if (!api) return false;

    // Safety check: descriptors must be the same length
    if (!descriptor1 || !descriptor2 || descriptor1.length !== descriptor2.length || descriptor1.length === 0) {
      return false;
    }

    const distance = api.euclideanDistance(descriptor1, descriptor2);
    return distance < 0.6; // Threshold for similarity
  } catch (error) {
    console.error('Error comparing faces:', error);
    return false;
  }
}
