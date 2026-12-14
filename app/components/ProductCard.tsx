import Link from 'next/link'
import React from 'react'

const ProductCard = () => {
  return (
    <div>
      <button onClick={() => console.log('clicked')}>Click me</button>
      <Link href="/users">product</Link>
    </div>
  )
}

export default ProductCard