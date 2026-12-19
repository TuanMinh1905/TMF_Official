import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

import mongoose from 'mongoose';
import Product from '../src/models/Product.js';

const products = [
  {
    name: 'Áo thun Boxy Cotton',
    type: 'Áo thun',
    gender: 'Unisex',
    shape: 'tee',
    color: '#BA8E91',
    colors: ['#BA8E91', '#f4eee2', '#675247', '#292b30'],
    price: 249000,
    tag: 'NEW',
    description: 'Áo thun boxy form rộng, chất cotton mềm, dễ phối đồ hàng ngày.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 12, M: 18, L: 15, XL: 10 },
  },
  {
    name: 'Polo Knit Seoul',
    type: 'Áo thun',
    gender: 'Unisex',
    shape: 'polo',
    color: '#AAB59B',
    colors: ['#AAB59B', '#eae0c4', '#323943', '#adc2da'],
    price: 329000,
    tag: 'NEW',
    description: 'Áo polo knit mang âm hưởng Seoul, cổ bẻ classic.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 10, M: 14, L: 12, XL: 8 },
  },
  {
    name: 'Quần suông Daily',
    type: 'Quần',
    gender: 'Unisex',
    shape: 'jeans',
    color: '#9EACC1',
    colors: ['#9EACC1', '#bca48e', '#343c47', '#e3d9c9'],
    price: 449000,
    tag: 'BESTSELLER',
    description: 'Quần suông daily fit, dễ mặc, dễ phối.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 8, M: 16, L: 14, XL: 9 },
  },
  {
    name: 'Cardigan Soft Knit',
    type: 'Áo khoác',
    gender: 'Unisex',
    shape: 'cardigan',
    color: '#E6D6C3',
    colors: ['#E6D6C3', '#b3c5d8', '#cfafb9', '#827167'],
    price: 549000,
    oldPrice: 649000,
    tag: 'SALE',
    description: 'Cardigan soft knit, dáng rộng thoải mái.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 6, M: 10, L: 8, XL: 5 },
  },
  {
    name: 'Sơ mi Corduroy Relaxed',
    type: 'Áo sơ mi',
    gender: 'Unisex',
    shape: 'shirt',
    color: '#AAB59B',
    colors: ['#AAB59B', '#d4a8b0', '#866759', '#b5b2aa', '#455469'],
    price: 379000,
    tag: 'NEW',
    description: 'Sơ mi corduroy relaxed fit, chất liệu đứng phom dễ mặc.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 10, M: 15, L: 12, XL: 7 },
  },
  {
    name: 'Quần tây Wide Fit',
    type: 'Quần',
    gender: 'Unisex',
    shape: 'jeans',
    color: '#B7A18D',
    colors: ['#B7A18D', '#686d76', '#e2d8c9', '#343536'],
    price: 499000,
    tag: '',
    description: 'Quần tây wide fit, lịch sự nhưng thoải mái.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 7, M: 12, L: 11, XL: 6 },
  },
  {
    name: 'Áo sơ mi Airy Oxford',
    type: 'Áo sơ mi',
    gender: 'Unisex',
    shape: 'shirt',
    color: '#9EACC1',
    colors: ['#9EACC1', '#e5d8e7', '#f3eee3', '#b5c9b7'],
    price: 399000,
    oldPrice: 499000,
    tag: 'SALE',
    description: 'Áo sơ mi oxford nhẹ nhàng, thoáng mát.',
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 9, M: 14, L: 13, XL: 8 },
  },
  {
    name: 'Túi Canvas Weekend',
    type: 'Phụ kiện',
    gender: 'Unisex',
    shape: 'bag',
    color: '#927262',
    colors: ['#927262', '#eae0c4', '#536756'],
    price: 199000,
    tag: '',
    description: 'Túi canvas weekend, rộng rãi, tiện lợi.',
    sizes: ['One size'],
    stock: { 'One size': 25 },
  },
];

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tmf');
    await Product.deleteMany({});
    await Product.create(products);
    console.log('Seed thanh cong: 8 san pham (kem ton kho theo size)');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed that bai:', err.message);
    process.exit(1);
  }
}

seed();
