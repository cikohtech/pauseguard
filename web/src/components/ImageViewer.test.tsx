import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import '@/i18n'
import { ImageViewer } from '@/components/ImageViewer'

const images = [
  { src: 'blob:a', name: 'a.png', alt: 'first' },
  { src: 'blob:b', name: 'b.png', alt: 'second' },
]

function Harness({ start = 0 }: { start?: number | null }) {
  const [index, setIndex] = useState<number | null>(start)
  return <ImageViewer images={images} index={index} onIndexChange={setIndex} />
}

test('shows the image with its name and position, and moves between images', async () => {
  render(<Harness />)
  const viewer = screen.getByTestId('image-viewer')
  expect(within(viewer).getByRole('img', { name: 'first' })).toHaveAttribute('src', 'blob:a')
  expect(viewer).toHaveTextContent('1 of 2')

  await userEvent.click(within(viewer).getByRole('button', { name: 'Next image' }))
  expect(within(viewer).getByRole('img', { name: 'second' })).toBeInTheDocument()
  await userEvent.keyboard('{ArrowRight}')
  expect(within(viewer).getByRole('img', { name: 'first' })).toBeInTheDocument()
})

test('zooms in and back out', async () => {
  render(<Harness />)
  const out = screen.getByRole('button', { name: 'Zoom out' })
  expect(out).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(out).toBeEnabled()
  await userEvent.click(screen.getByRole('button', { name: /Reset zoom \(160%\)/ }))
  expect(out).toBeDisabled()
})

test('closes with Escape and the back button', async () => {
  const { unmount } = render(<Harness />)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByTestId('image-viewer')).toBeNull()
  unmount()
  render(<Harness />)
  await userEvent.click(screen.getByRole('button', { name: 'Close viewer' }))
  expect(screen.queryByTestId('image-viewer')).toBeNull()
})

test('renders nothing when closed', () => {
  render(<Harness start={null} />)
  expect(screen.queryByTestId('image-viewer')).toBeNull()
})
