import checkpoint from './checkpoint.cjs';
export default checkpoint;
export const {
  captureCheckpoint,
  isCheckpointCurrent,
  keepStores,
  needsAdoption,
  pageOnly,
  renderCheckpoint,
} = checkpoint;
