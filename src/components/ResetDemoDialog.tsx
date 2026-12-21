import { Button, Dialog } from '../ui'

export default function ResetDemoDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => void }) {
  return (
    <Dialog
      open
      onClose={onClose}
      title="Start the demo over?"
      description="Your demo tasks are replaced by the samples. This cannot be undone."
      footer={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm}>Reset demo data</Button>
      </>}
    />
  )
}
