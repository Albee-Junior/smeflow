import type { Customer } from '../types/customer'

const date = new Date()
const daysAgo = (days: number) => new Date(date.getTime() - days * 86_400_000).toISOString()

export const initialCustomers: Customer[] = [
  { id: 'cus-ama-serwaa', name: 'Ama Serwaa', type: 'Individual', phone: '024 555 0182', email: 'ama.serwaa@example.com', address: '14 Oxford Street, Osu, Accra', ghanaPostGps: 'GA-123-4567', businessName: '', notes: [], registeredAt: daysAgo(140), status: 'Active' },
  { id: 'cus-kwame-asante', name: 'Kwame Asante', type: 'Individual', phone: '020 221 4600', email: 'kwame.asante@example.com', address: 'East Legon, Accra', ghanaPostGps: '', businessName: '', notes: [], registeredAt: daysAgo(125), status: 'Active' },
  { id: 'cus-abena-owusu', name: 'Abena Owusu', type: 'Individual', phone: '055 643 0128', email: 'abena.owusu@example.com', address: 'Adum, Kumasi', ghanaPostGps: 'AK-222-9031', businessName: '', notes: [], registeredAt: daysAgo(115), status: 'Active' },
  { id: 'cus-kofi-mensah', name: 'Kofi Mensah', type: 'Individual', phone: '024 309 7281', email: 'kofi.mensah@example.com', address: 'Labone, Accra', ghanaPostGps: '', businessName: '', notes: [], registeredAt: daysAgo(98), status: 'Active' },
  { id: 'cus-efua-boateng', name: 'Efua Boateng', type: 'Individual', phone: '027 901 2460', email: 'efua.boateng@example.com', address: 'Cape Coast, Central Region', ghanaPostGps: '', businessName: '', notes: [], registeredAt: daysAgo(83), status: 'Active' },
  { id: 'cus-yaw-ofori', name: 'Yaw Ofori', type: 'Business', phone: '050 337 4219', email: 'orders@oforihouse.example', address: 'Spintex Road, Accra', ghanaPostGps: 'GS-812-2240', businessName: 'Ofori House & Home', notes: [], registeredAt: daysAgo(72), status: 'Active' },
  { id: 'cus-akua-frimpong', name: 'Akua Frimpong', type: 'Business', phone: '026 478 5201', email: 'akua@thecourtyard.example', address: 'Kumasi City Mall, Kumasi', ghanaPostGps: 'AK-448-1903', businessName: 'The Courtyard Store', notes: [], registeredAt: daysAgo(51), status: 'Active' },
  { id: 'cus-nana-adjei', name: 'Nana Adjei', type: 'Individual', phone: '054 105 9921', email: '', address: 'Dansoman, Accra', ghanaPostGps: '', businessName: '', notes: [], registeredAt: daysAgo(32), status: 'Active' },
  { id: 'cus-kwesi-retail', name: 'Kwesi Retail Hub', type: 'Business', phone: '+44 20 7946 0218', email: 'procurement@kwesiretail.example', address: 'Osu, Accra', ghanaPostGps: 'GA-099-2100', businessName: 'Kwesi Retail Hub', notes: [], registeredAt: daysAgo(3), status: 'Active' },
  { id: 'cus-akosua-boateng', name: 'Akosua Boateng', type: 'Individual', phone: '024 881 3026', email: 'akosua.boateng@example.com', address: '', ghanaPostGps: '', businessName: '', notes: [], registeredAt: daysAgo(1), status: 'Active' },
  { id: 'cus-abdul-rahman', name: 'Abdul Rahman', type: 'Individual', phone: '+1 (415) 555-0146', email: 'abdul.r@example.com', address: 'London, United Kingdom', ghanaPostGps: '', businessName: '', notes: [], registeredAt: daysAgo(205), status: 'Archived' },
]
