// Catalogue of Indian places for the 360° tour pickers (chat panel + voice page).
// Names are real, geocodable places; imagery is resolved live by the backend
// (verified 360s → Mapillary → Wikimedia Commons), so any entry here can be opened.

export const PLACE_GROUPS = [
  {
    key: 'monuments', label: 'Monuments', places: [
      ['Taj Mahal', 'Uttar Pradesh'], ['Qutub Minar', 'Delhi'], ['Red Fort', 'Delhi'], ['India Gate', 'Delhi'],
      ['Humayun\'s Tomb', 'Delhi'], ['Gateway of India', 'Maharashtra'], ['Charminar', 'Telangana'],
      ['Victoria Memorial', 'West Bengal'], ['Hawa Mahal', 'Rajasthan'], ['Bara Imambara', 'Uttar Pradesh'],
      ['Rumi Darwaza', 'Uttar Pradesh'], ['Gol Gumbaz', 'Karnataka'], ['Buland Darwaza', 'Uttar Pradesh'],
      ['Jantar Mantar Jaipur', 'Rajasthan'], ['Sanchi Stupa', 'Madhya Pradesh'],
    ],
  },
  {
    key: 'heritage', label: 'Heritage & forts', places: [
      ['Hampi', 'Karnataka'], ['Khajuraho', 'Madhya Pradesh'], ['Konark Sun Temple', 'Odisha'],
      ['Ajanta Caves', 'Maharashtra'], ['Ellora Caves', 'Maharashtra'], ['Fatehpur Sikri', 'Uttar Pradesh'],
      ['Mahabalipuram', 'Tamil Nadu'], ['Amber Fort', 'Rajasthan'], ['Mehrangarh Fort', 'Rajasthan'],
      ['Jaisalmer Fort', 'Rajasthan'], ['Chittorgarh Fort', 'Rajasthan'], ['Kumbhalgarh Fort', 'Rajasthan'],
      ['Gwalior Fort', 'Madhya Pradesh'], ['Golconda Fort', 'Telangana'], ['Orchha', 'Madhya Pradesh'],
      ['Mandu', 'Madhya Pradesh'], ['Rani ki Vav', 'Gujarat'], ['Pattadakal', 'Karnataka'],
      ['City Palace Udaipur', 'Rajasthan'], ['Mysore Palace', 'Karnataka'],
    ],
  },
  {
    key: 'temples', label: 'Temples & shrines', places: [
      ['Golden Temple', 'Punjab'], ['Kashi Vishwanath', 'Uttar Pradesh'], ['Meenakshi Temple', 'Tamil Nadu'],
      ['Brihadeeswarar Temple', 'Tamil Nadu'], ['Kedarnath', 'Uttarakhand'], ['Badrinath', 'Uttarakhand'],
      ['Somnath Temple', 'Gujarat'], ['Jagannath Temple Puri', 'Odisha'], ['Tirupati', 'Andhra Pradesh'],
      ['Ram Mandir Ayodhya', 'Uttar Pradesh'], ['Akshardham Delhi', 'Delhi'], ['Lotus Temple', 'Delhi'],
      ['Vaishno Devi', 'Jammu and Kashmir'], ['Kamakhya Temple', 'Assam'], ['Rameswaram', 'Tamil Nadu'],
      ['Mahabodhi Temple', 'Bihar'], ['Jama Masjid Delhi', 'Delhi'], ['Haji Ali Dargah', 'Maharashtra'],
      ['Basilica of Bom Jesus', 'Goa'], ['Hemis Monastery', 'Ladakh'],
    ],
  },
  {
    key: 'hills', label: 'Hill stations', places: [
      ['Kalpa', 'Himachal Pradesh'], ['Shimla', 'Himachal Pradesh'], ['Manali', 'Himachal Pradesh'],
      ['Dharamshala', 'Himachal Pradesh'], ['Kasol', 'Himachal Pradesh'], ['Dalhousie', 'Himachal Pradesh'],
      ['Mussoorie', 'Uttarakhand'], ['Nainital', 'Uttarakhand'], ['Auli', 'Uttarakhand'], ['Munsiyari', 'Uttarakhand'],
      ['Darjeeling', 'West Bengal'], ['Gangtok', 'Sikkim'], ['Shillong', 'Meghalaya'], ['Tawang', 'Arunachal Pradesh'],
      ['Ooty', 'Tamil Nadu'], ['Kodaikanal', 'Tamil Nadu'], ['Munnar', 'Kerala'], ['Coorg', 'Karnataka'],
      ['Mount Abu', 'Rajasthan'], ['Gulmarg', 'Jammu and Kashmir'], ['Pahalgam', 'Jammu and Kashmir'],
      ['Ziro', 'Arunachal Pradesh'], ['Mahabaleshwar', 'Maharashtra'], ['Pachmarhi', 'Madhya Pradesh'],
    ],
  },
  {
    key: 'mountains', label: 'Mountains & treks', places: [
      ['Spiti Valley', 'Himachal Pradesh'], ['Leh', 'Ladakh'], ['Nubra Valley', 'Ladakh'], ['Khardung La', 'Ladakh'],
      ['Rohtang Pass', 'Himachal Pradesh'], ['Triund', 'Himachal Pradesh'], ['Kheerganga', 'Himachal Pradesh'],
      ['Hampta Pass', 'Himachal Pradesh'], ['Kedarkantha', 'Uttarakhand'], ['Valley of Flowers', 'Uttarakhand'],
      ['Chopta Tungnath', 'Uttarakhand'], ['Roopkund', 'Uttarakhand'], ['Sandakphu', 'West Bengal'],
      ['Dzükou Valley', 'Nagaland'], ['Goecha La', 'Sikkim'], ['Kanchenjunga', 'Sikkim'],
      ['Nanda Devi', 'Uttarakhand'], ['Kudremukh', 'Karnataka'], ['Kalsubai', 'Maharashtra'],
    ],
  },
  {
    key: 'beaches', label: 'Beaches & islands', places: [
      ['Palolem Beach', 'Goa'], ['Baga Beach', 'Goa'], ['Anjuna Beach', 'Goa'], ['Gokarna', 'Karnataka'],
      ['Varkala', 'Kerala'], ['Kovalam', 'Kerala'], ['Radhanagar Beach', 'Andaman and Nicobar'],
      ['Havelock Island', 'Andaman and Nicobar'], ['Neil Island', 'Andaman and Nicobar'], ['Agatti', 'Lakshadweep'],
      ['Marina Beach', 'Tamil Nadu'], ['Kanyakumari', 'Tamil Nadu'], ['Pondicherry Promenade', 'Puducherry'],
      ['Puri Beach', 'Odisha'], ['Tarkarli', 'Maharashtra'], ['Diu', 'Dadra and Nagar Haveli and Daman and Diu'],
      ['Om Beach', 'Karnataka'], ['Juhu Beach', 'Maharashtra'],
    ],
  },
  {
    key: 'water', label: 'Lakes, rivers & falls', places: [
      ['Pangong Lake', 'Ladakh'], ['Dal Lake', 'Jammu and Kashmir'], ['Tso Moriri', 'Ladakh'],
      ['Chandratal', 'Himachal Pradesh'], ['Lake Pichola', 'Rajasthan'], ['Nainital Lake', 'Uttarakhand'],
      ['Loktak Lake', 'Manipur'], ['Chilika Lake', 'Odisha'], ['Umiam Lake', 'Meghalaya'], ['Gurudongma Lake', 'Sikkim'],
      ['Varanasi Ghats', 'Uttar Pradesh'], ['Har Ki Pauri', 'Uttarakhand'], ['Triveni Sangam', 'Uttar Pradesh'],
      ['Rishikesh', 'Uttarakhand'], ['Alleppey Backwaters', 'Kerala'], ['Majuli', 'Assam'],
      ['Jog Falls', 'Karnataka'], ['Dudhsagar Falls', 'Goa'], ['Athirappilly Falls', 'Kerala'],
      ['Nohkalikai Falls', 'Meghalaya'], ['Dawki', 'Meghalaya'],
    ],
  },
  {
    key: 'nature', label: 'Parks & wildlife', places: [
      ['Jim Corbett', 'Uttarakhand'], ['Ranthambore', 'Rajasthan'], ['Kaziranga', 'Assam'],
      ['Bandhavgarh', 'Madhya Pradesh'], ['Kanha', 'Madhya Pradesh'], ['Sundarbans', 'West Bengal'],
      ['Gir National Park', 'Gujarat'], ['Periyar', 'Kerala'], ['Bandipur', 'Karnataka'],
      ['Rann of Kutch', 'Gujarat'], ['Thar Desert Sam Sand Dunes', 'Rajasthan'], ['Living Root Bridges', 'Meghalaya'],
      ['Lodhi Garden', 'Delhi'], ['Brindavan Gardens', 'Karnataka'], ['Lalbagh', 'Karnataka'],
      ['Tulip Garden Srinagar', 'Jammu and Kashmir'],
    ],
  },
  {
    key: 'cities', label: 'Cities', places: [
      ['Delhi', 'Delhi'], ['Mumbai', 'Maharashtra'], ['Kolkata', 'West Bengal'], ['Chennai', 'Tamil Nadu'],
      ['Bengaluru', 'Karnataka'], ['Hyderabad', 'Telangana'], ['Jaipur', 'Rajasthan'], ['Udaipur', 'Rajasthan'],
      ['Jodhpur', 'Rajasthan'], ['Lucknow', 'Uttar Pradesh'], ['Varanasi', 'Uttar Pradesh'], ['Amritsar', 'Punjab'],
      ['Ahmedabad', 'Gujarat'], ['Kochi', 'Kerala'], ['Mysuru', 'Karnataka'], ['Pune', 'Maharashtra'],
      ['Bhopal', 'Madhya Pradesh'], ['Indore', 'Madhya Pradesh'], ['Bhubaneswar', 'Odisha'], ['Guwahati', 'Assam'],
      ['Chandigarh', 'Chandigarh'], ['Srinagar', 'Jammu and Kashmir'], ['Puducherry', 'Puducherry'],
      ['Madurai', 'Tamil Nadu'], ['Agra', 'Uttar Pradesh'], ['Pushkar', 'Rajasthan'],
    ],
  },
];

export const ALL_PLACES = PLACE_GROUPS.flatMap((g) => g.places.map(([name, state]) => ({ name, state, group: g.key })));

export const searchPlaces = (q, group) => {
  const needle = q.trim().toLowerCase();
  return ALL_PLACES.filter((p) =>
    (!group || group === 'all' || p.group === group)
    && (!needle || p.name.toLowerCase().includes(needle) || p.state.toLowerCase().includes(needle)));
};
