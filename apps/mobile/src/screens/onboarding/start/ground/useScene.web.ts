import type { Scene, SceneInput } from "./scene";
import { useMoving } from "./useMoving";
import { usePictures } from "./usePictures";

/**
 * In the Windows app and in a browser the road moves as on the phones, drawn by a worker (`stage/`). Only a computer that can't
 * draw it smoothly, which shows before anything of it is seen, has pictures of it instead.
 */
export function useScene(input: SceneInput): Scene {
  const moving = useMoving(input);
  const pictures = usePictures(input, moving.never);
  return moving.never ? pictures : moving;
}
