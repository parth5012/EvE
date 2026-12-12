import type { SVGProps } from "react";

/**
 * EvE mark: an E, a V and a mirrored E on one baseline. Drawn as geometry so it
 * keeps its shape at any size and without a bundled font.
 */
export function EvEWordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 392 180" xmlns="http://www.w3.org/2000/svg">
      <g fill="currentColor">
        <path d="M0 0h120v36H0zM0 72h96v36H0zM0 144h120v36H0zM0 0h36v180H0z" />
        <path d="M146 0h36l14 124L210 0h36l-30 180h-40z" />
        <path d="M272 0h120v36H272zM296 72h96v36h-96zM272 144h120v36H272zM356 0h36v180h-36z" />
      </g>
    </svg>
  );
}
