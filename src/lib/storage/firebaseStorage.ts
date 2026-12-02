import { deleteObject, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { getFirebaseApp } from '@/lib/firebaseApp';
import type { StorageAdapter } from './types';

const firebaseStorage = getStorage(getFirebaseApp());

export const storage: StorageAdapter = {
  upload(path, blob, contentType, onProgress) {
    return new Promise<string>((resolve, reject) => {
      const storageRef = ref(firebaseStorage, path);
      const task = uploadBytesResumable(storageRef, blob, { contentType });
      task.on(
        'state_changed',
        (snapshot) => {
          const percent = snapshot.totalBytes > 0 ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100) : 0;
          onProgress?.(percent);
        },
        (error) => reject(error),
        () => {
          void getDownloadURL(task.snapshot.ref).then(resolve, reject);
        },
      );
    });
  },

  async getUrl(path) {
    return getDownloadURL(ref(firebaseStorage, path));
  },

  async remove(path) {
    await deleteObject(ref(firebaseStorage, path));
  },
};
