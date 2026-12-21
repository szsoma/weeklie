/** Fills the screen when there is nothing to show yet. */
export default function LoadProblem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="grid flex-1 place-content-center justify-items-center gap-4 px-6 text-center text-muted">
      {message}
      <button type="button" onClick={onRetry} className="secondary-btn">Retry</button>
    </div>
  )
}
