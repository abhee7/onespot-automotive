import type { SeedCustomer } from "./types";

// Sample customers. Emails use the reserved example.com domain; phones are obviously fake.
export const customers: SeedCustomer[] = [
  { name: "Aarav Deshpande", email: "aarav.deshpande@example.com", phone: "+91 90000 00101", address: { line1: "Flat 4B, Sai Krupa Society", line2: "Kothrud", city: "Pune", state: "Maharashtra", postalCode: "411038" } },
  { name: "Neha Joshi", email: "neha.joshi@example.com", phone: "+91 90000 00102", address: { line1: "27 Shivneri Row House", line2: "Aundh", city: "Pune", state: "Maharashtra", postalCode: "411007" } },
  { name: "Siddharth Pawar", email: "siddharth.pawar@example.com", phone: "+91 90000 00103", address: { line1: "Plot 18, Karve Nagar", city: "Pune", state: "Maharashtra", postalCode: "411052" } },
  { name: "Priya Kulkarni", email: "priya.kulkarni@example.com", phone: "+91 90000 00104", address: { line1: "5/2 Gokhale Park", city: "Nashik", state: "Maharashtra", postalCode: "422005" } },
  { name: "Rohan Mhatre", email: "rohan.mhatre@example.com", phone: "+91 90000 00105", address: { line1: "Flat 302, Orchid Heights", line2: "Andheri East", city: "Mumbai", state: "Maharashtra", postalCode: "400069" } },
  { name: "Sneha Patil", email: "sneha.patil@example.com", phone: "+91 90000 00106", address: { line1: "14 Dhole Patil Road", city: "Pune", state: "Maharashtra", postalCode: "411001" } },
  { name: "Vikram Shinde", email: "vikram.shinde@example.com", phone: "+91 90000 00107", address: { line1: "Bungalow 9, Pimple Saudagar", city: "Pune", state: "Maharashtra", postalCode: "411027" } },
  { name: "Ananya Rane", email: "ananya.rane@example.com", phone: "+91 90000 00108", address: { line1: "402 Lotus Residency", line2: "Powai", city: "Mumbai", state: "Maharashtra", postalCode: "400076" } },
  { name: "Ketan Gaikwad", email: "ketan.gaikwad@example.com", phone: "+91 90000 00109", address: { line1: "Shop 3, Station Road", city: "Nashik", state: "Maharashtra", postalCode: "422101" } },
  { name: "Meera Bhosale", email: "meera.bhosale@example.com", phone: "+91 90000 00110", address: { line1: "8 Wakad Gardens", city: "Pune", state: "Maharashtra", postalCode: "411057" } },
  { name: "Ishaan Sawant", email: "ishaan.sawant@example.com", phone: "+91 90000 00111", address: { line1: "C-12 Dadar Heights", city: "Mumbai", state: "Maharashtra", postalCode: "400014" } },
  { name: "Tanvi Jadhav", email: "tanvi.jadhav@example.com", phone: "+91 90000 00112", address: { line1: "61 Pathardi Phata", city: "Nashik", state: "Maharashtra", postalCode: "422010" } },
];
