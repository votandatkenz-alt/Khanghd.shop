import type { MachineGroup, ProductionMachine, ServicePackage } from '../types/store';

export const MIXED_FOOD_MACHINE_ID = 'mixed';

export const MACHINE_GROUP_ORDER: MachineGroup[] = [
  'food',
  'jewelry',
  'smelter',
  'ingredients',
];

export const MACHINE_GROUP_META: Record<
  MachineGroup,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    headerClass: string;
    accentTextClass: string;
  }
> = {
  food: {
    label: 'FOOD (Đồ ăn & Đồ uống)',
    shortLabel: 'FOOD',
    description: 'Máy sản xuất thức ăn, bánh, đồ uống và món ăn',
    badgeClass: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]',
    headerClass: 'bg-[#F0FDF4] border-[#BBF7D0]',
    accentTextClass: 'text-[#166534]',
  },
  jewelry: {
    label: 'TRANG SỨC',
    shortLabel: 'TRANG SỨC',
    description: 'Máy sản xuất nhẫn, vòng cổ, vòng tay và trang sức',
    badgeClass: 'bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]',
    headerClass: 'bg-[#FAF5FF] border-[#E9D5FF]',
    accentTextClass: 'text-[#6B21A8]',
  },
  smelter: {
    label: 'THỎI (Luyện kim)',
    shortLabel: 'THỎI',
    description: 'Máy luyện kim và sản xuất các loại thỏi kim loại',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
    headerClass: 'bg-[#FFFBEB] border-[#FDE68A]',
    accentTextClass: 'text-[#92400E]',
  },
  ingredients: {
    label: 'NGUYÊN LIỆU & CHẾ TẠO',
    shortLabel: 'NGUYÊN LIỆU',
    description: 'Máy sản xuất nguyên liệu, sữa, đường, vải và vật liệu chế tạo',
    badgeClass: 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]',
    headerClass: 'bg-[#F0F9FF] border-[#BAE6FD]',
    accentTextClass: 'text-[#075985]',
  },
};

function items(machineId: string, names: string[]) {
  return names.map((name, idx) => ({
    id: `${machineId}-item-${idx + 1}`,
    name,
  }));
}

export const DEFAULT_PRODUCTION_MACHINES: ProductionMachine[] = [
  // ==========================================================================
  // 1. FOOD (33 machines)
  // ==========================================================================
  {
    id: 'bakery',
    nameVi: 'Lò bánh mì',
    nameEn: 'Bakery',
    imageUrl: '',
    group: 'food',
    unlockLevel: 2,
    active: true,
    products: items('bakery', [
      'Bánh mì (Bread)',
      'Bánh mì ngô (Corn Bread)',
      'Bánh quy (Cookie)',
      'Bánh nướng xốp mâm xôi (Raspberry Muffin)',
      'Bánh nướng xốp việt quất (Blackberry Muffin)',
      'Pizza',
      'Pizza cay (Spicy Pizza)',
      'Bánh mì khoai tây (Potato Bread)',
      'Pizza hải sản (Frutti di Mare Pizza)',
      'Bánh sừng bò gừng (Gingerbread Cookie)',
      'Bánh dứa dừa (Pineapple Coconut Bars)',
      'Bánh mì chuối (Banana Bread)',
      'Bánh quy macarons (Macaroon)',
      'Bánh mì tỏi (Garlic Bread)',
    ]),
  },
  {
    id: 'popcorn-pot',
    nameVi: 'Nồi bỏng ngô',
    nameEn: 'Popcorn Pot',
    imageUrl: '',
    group: 'food',
    unlockLevel: 8,
    active: true,
    products: items('popcorn-pot', [
      'Bỏng ngô (Popcorn)',
      'Bỏng ngô bơ (Buttered Popcorn)',
      'Bỏng ngô ớt (Chili Popcorn)',
      'Bỏng ngô mật ong (Honey Popcorn)',
      'Bỏng ngô sô-cô-la (Chocolate Popcorn)',
      'Bỏng ngô vặt (Snack Mix)',
    ]),
  },
  {
    id: 'bbq-grill',
    nameVi: 'Lò nướng BBQ',
    nameEn: 'BBQ Grill',
    imageUrl: '',
    group: 'food',
    unlockLevel: 9,
    active: true,
    products: items('bbq-grill', [
      'Thịt xông khói và trứng (Bacon and Eggs)',
      'Bánh mì kẹp thịt (Hamburger)',
      'Bánh kếp (Pancake)',
      'Cà chua nướng (Roasted Tomatoes)',
      'Khoai tây nướng (Baked Potato)',
      'Bánh kẹp cá (Fish Burger)',
      'Cá xiên nướng (Fish and Chips)',
      'Tôm hùm xiên (Lobster Skewer)',
      'Hành tây nướng (Grilled Onion)',
      'Ớt nhồi thịt (Stuffed Peppers)',
      'Nấm nướng (Grilled Eggplant)',
      'Bánh kẹp tỏi (Garlic Bread)',
      'Sườn nướng mùa đông (Winter Veggies)',
      'Tôm nướng bơ tỏi (Grilled Asparagus)',
      'Củ cải nướng (Grilled Zucchini)',
    ]),
  },
  {
    id: 'pie-oven',
    nameVi: 'Lò bánh nướng',
    nameEn: 'Pie Oven',
    imageUrl: '',
    group: 'food',
    unlockLevel: 14,
    active: true,
    products: items('pie-oven', [
      'Bánh cà rốt (Carrot Pie)',
      'Bánh bí ngô (Pumpkin Pie)',
      'Bánh thịt xông khói (Bacon Pie)',
      'Bánh táo (Apple Pie)',
      'Bánh cá (Fish Pie)',
      'Bánh phô mai (Feta Pie)',
      'Bánh thịt hầm (Casserole)',
      'Bánh chăn cừu (Shepherd’s Pie)',
      'Bánh thịt đào (Peach Tart)',
      'Bánh sô-cô-la (Chocolate Pie)',
      'Bánh chanh (Lemon Pie)',
      'Bánh nấm (Mushroom Pot Pie)',
      'Bánh trứng (Eggplant Parmesan)',
    ]),
  },
  {
    id: 'cake-oven',
    nameVi: 'Lò bánh kem',
    nameEn: 'Cake Oven',
    imageUrl: '',
    group: 'food',
    unlockLevel: 21,
    active: true,
    products: items('cake-oven', [
      'Bánh cà rốt kem (Carrot Cake)',
      'Bánh kem (Cream Cake)',
      'Bánh dâu (Strawberry Cake)',
      'Bánh kem đỏ (Red Berry Cake)',
      'Bánh phô mai (Cheesecake)',
      'Bánh sô-cô-la (Chocolate Cake)',
      'Bánh khoai tây phô mai (Potato Feta Cake)',
      'Bánh chanh (Lemon Cake)',
      'Bánh mật ong táo (Honey Apple Cake)',
      'Bánh trái cây (Fruit Cake)',
      'Bánh dứa (Pineapple Cake)',
      'Bánh lựu (Pomegranate Cake)',
      'Bánh fancy (Fancy Cake)',
    ]),
  },
  {
    id: 'juice-press',
    nameVi: 'Máy ép trái cây',
    nameEn: 'Juice Press',
    imageUrl: '',
    group: 'food',
    unlockLevel: 26,
    active: true,
    products: items('juice-press', [
      'Nước ép cà rốt (Carrot Juice)',
      'Nước ép táo (Apple Juice)',
      'Nước ép anh đào (Cherry Juice)',
      'Nước ép dâu rừng (Berry Juice)',
      'Nước ép cà chua (Tomato Juice)',
      'Nước ép cam (Orange Juice)',
      'Nước ép nho (Grape Juice)',
      'Nước ép dứa (Pineapple Juice)',
      'Nước ép xoài (Mango Juice)',
      'Nước ép dưa hấu (Watermelon Juice)',
      'Nước ép lựu (Pomegranate Juice)',
      'Nước ép ổi (Guava Juice)',
    ]),
  },
  {
    id: 'ice-cream-maker',
    nameVi: 'Máy làm kem',
    nameEn: 'Ice Cream Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 29,
    active: true,
    products: items('ice-cream-maker', [
      'Chén kem vani (Vanilla Ice Cream)',
      'Kem anh đào (Cherry Popsicle)',
      'Kem dâu (Strawberry Ice Cream)',
      'Kem sô-cô-la (Chocolate Ice Cream)',
      'Kem chanh (Orange Sorbet)',
      'Kem đào (Peach Ice Cream)',
      'Kem chuối tách đôi (Banana Split)',
      'Kem bạc hà (Mint Ice Cream)',
      'Kem vừng (Sesame Ice Cream)',
      'Kem bơ đậu phộng (Peanut Butter Milkshake)',
      'Kem dứa dừa (Coconut Ice Cream)',
      'Kem trái cây nhiệt đới (Fruit Sorbet)',
      'Kem xoài (Mango Ice Cream)',
      'Kem oải hương (Affogato)',
    ]),
  },
  {
    id: 'jam-maker',
    nameVi: 'Máy làm mứt',
    nameEn: 'Jam Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 35,
    active: true,
    products: items('jam-maker', [
      'Mứt táo (Apple Jam)',
      'Mứt mâm xôi (Raspberry Jam)',
      'Mứt việt quất (Blackberry Jam)',
      'Mứt anh đào (Cherry Jam)',
      'Mứt dâu (Strawberry Jam)',
      'Mứt cam (Orange Marmalade)',
      'Mứt đào (Peach Jam)',
      'Mứt nho (Grape Jam)',
      'Mứt mận (Plum Jam)',
      'Mứt chanh dây (Passion Fruit Jam)',
    ]),
  },
  {
    id: 'coffee-kiosk',
    nameVi: 'Quầy cà phê',
    nameEn: 'Coffee Kiosk',
    imageUrl: '',
    group: 'food',
    unlockLevel: 42,
    active: true,
    products: items('coffee-kiosk', [
      'Espresso',
      'Cà phê sữa (Caffè Latte)',
      'Cà phê Mocha (Caffè Mocha)',
      'Mâm xôi Mocha (Raspberry Mocha)',
      'Sô-cô-la nóng (Hot Chocolate)',
      'Cà phê đá chuối (Iced Banana Latte)',
      'Cà phê caramel (Caramel Latte)',
    ]),
  },
  {
    id: 'soup-kitchen',
    nameVi: 'Bếp súp',
    nameEn: 'Soup Kitchen',
    imageUrl: '',
    group: 'food',
    unlockLevel: 46,
    active: true,
    products: items('soup-kitchen', [
      'Súp tôm hùm (Lobster Soup)',
      'Súp cà chua (Tomato Soup)',
      'Súp bí ngô (Pumpkin Soup)',
      'Súp cá (Fish Soup)',
      'Súp hành tây (Onion Soup)',
      'Súp mì (Noodle Soup)',
      'Súp cải bắp (Cabbage Soup)',
      'Súp khoai tây (Potato Soup)',
      'Súp ớt chuông (Bell Pepper Soup)',
      'Súp bông cải (Broccoli Soup)',
      'Súp nấm (Mushroom Soup)',
      'Súp măng tây (Asparagus Soup)',
    ]),
  },
  {
    id: 'candy-machine',
    nameVi: 'Máy làm kẹo',
    nameEn: 'Candy Machine',
    imageUrl: '',
    group: 'food',
    unlockLevel: 51,
    active: true,
    products: items('candy-machine', [
      'Táo bọc đường (Caramel Apple)',
      'Kẹo bơ cứng (Toffee)',
      'Sô-cô-la (Chocolate)',
      'Kẹo mút (Lollipop)',
      'Kẹo dẻo đậu (Jelly Beans)',
      'Kẹo bông gòn (Cotton Candy)',
      'Kẹo mè (Sesame Brittle)',
      'Kẹo bơ đậu phộng mật ong (Honey Peanuts)',
    ]),
  },
  {
    id: 'sauce-maker',
    nameVi: 'Máy làm nước sốt',
    nameEn: 'Sauce Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 54,
    active: true,
    products: items('sauce-maker', [
      'Nước tương (Soy Sauce)',
      'Dầu ô liu (Olive Oil)',
      'Sốt Mayonnaise (Mayonnaise)',
      'Sốt chanh (Lemon Curd)',
      'Mứt mật ong (Honey)',
      'Sốt cà chua cay (Salsa)',
      'Mù tạt (Tartar Sauce)',
      'Sốt đậu phộng (Soybean Oil)',
      'Sốt húng quế (Olive Dip)',
      'Sốt nấm (Hummus)',
      'Sốt dừa (Soy Dip)',
      'Sốt đào (Chutney)',
    ]),
  },
  {
    id: 'sushi-bar',
    nameVi: 'Quầy Sushi',
    nameEn: 'Sushi Bar',
    imageUrl: '',
    group: 'food',
    unlockLevel: 56,
    active: true,
    products: items('sushi-bar', [
      'Cuộn Sushi (Sushi Roll)',
      'Sushi tôm hùm (Lobster Sushi)',
      'Sushi trứng (Egg Sushi)',
      'Sushi lớn (Big Sushi Roll)',
      'Cơm nắm (Rice Ball)',
    ]),
  },
  {
    id: 'salad-bar',
    nameVi: 'Quầy Salad',
    nameEn: 'Salad Bar',
    imageUrl: '',
    group: 'food',
    unlockLevel: 58,
    active: true,
    products: items('salad-bar', [
      'Salad phô mai (Feta Salad)',
      'Salad thịt xông khói (BLT Salad)',
      'Salad hải sản (Seafood Salad)',
      'Salad mì (Pasta Salad)',
      'Salad rau củ (Veggie Platter)',
      'Salad trái cây (Fruit Salad)',
      'Salad mùa hè (Summer Salad)',
      'Salad dưa leo (Cucumber Salad)',
      'Salad bắp cải (Coleslaw)',
      'Salad nấm (Mushroom Salad)',
      'Salad củ dền (Beetroot Salad)',
      'Salad xoài (Mango Salad)',
    ]),
  },
  {
    id: 'sandwich-bar',
    nameVi: 'Quầy Sandwich',
    nameEn: 'Sandwich Bar',
    imageUrl: '',
    group: 'food',
    unlockLevel: 61,
    active: true,
    products: items('sandwich-bar', [
      'Bánh mì rau củ (Veggie Bagel)',
      'Bánh mì thịt xông khói (Bacon Toast)',
      'Bánh mì trứng (Egg Sandwich)',
      'Bánh mì mật ong (Honey Toast)',
      'Bánh mì bơ đậu phộng (Peanut Butter and Jelly Sandwich)',
      'Bánh mì hành tây (Onion Melt)',
      'Bánh mì dưa leo (Cucumber Sandwich)',
      'Bánh mì đậu gà (Hummus Wrap)',
    ]),
  },
  {
    id: 'smoothie-mixer',
    nameVi: 'Máy xay sinh tố',
    nameEn: 'Smoothie Mixer',
    imageUrl: '',
    group: 'food',
    unlockLevel: 64,
    active: true,
    products: items('smoothie-mixer', [
      'Sinh tố dâu rừng (Berry Smoothie)',
      'Sinh tố xanh (Green Smoothie)',
      'Sinh tố sữa chua (Yogurt Smoothie)',
      'Sinh tố dưa leo (Cucumber Smoothie)',
      'Sinh tố đen (Black Sesame Smoothie)',
      'Sinh tố mận (Plum Smoothie)',
      'Sinh tố nhiệt đới (Tropical Smoothie)',
      'Sinh tố xoài (Mango Smoothie)',
      'Sinh tố dừa (Coconut Smoothie)',
    ]),
  },
  {
    id: 'wok-kitchen',
    nameVi: 'Bếp chảo Wok',
    nameEn: 'Wok Kitchen',
    imageUrl: '',
    group: 'food',
    unlockLevel: 69,
    active: true,
    products: items('wok-kitchen', [
      'Cơm chiên (Fried Rice)',
      'Đậu phụ xào (Tofu Stir Fry)',
      'Mì xào cay (Spicy Fish)',
      'Bánh xếp rau củ (Peanut Noodles)',
      'Cơm cà ri (Curry Rice)',
      'Mì xào thập cẩm (Pad Thai)',
    ]),
  },
  {
    id: 'pasta-kitchen',
    nameVi: 'Bếp mì Ý',
    nameEn: 'Pasta Kitchen',
    imageUrl: '',
    group: 'food',
    unlockLevel: 72,
    active: true,
    products: items('pasta-kitchen', [
      'Mì kem (Gnocchi)',
      'Mì sốt rau (Veggie Lasagna)',
      'Mì tôm hùm (Lobster Pasta)',
      'Mì Carbonara (Pasta Carbonara)',
      'Mì nấm (Mushroom Pasta)',
      'Mì bí ngô (Spicy Pasta)',
      'Mì bông cải (Broccoli Pasta)',
    ]),
  },
  {
    id: 'hot-dog-stand',
    nameVi: 'Quầy Hot Dog',
    nameEn: 'Hot Dog Stand',
    imageUrl: '',
    group: 'food',
    unlockLevel: 75,
    active: true,
    products: items('hot-dog-stand', [
      'Hot Dog cổ điển (Hot Dog)',
      'Hot Dog đậu phụ (Tofu Dog)',
      'Hot Dog bắp (Corn Dog)',
      'Hot Dog hành tây (Onion Dog)',
    ]),
  },
  {
    id: 'donut-maker',
    nameVi: 'Máy làm bánh Donut',
    nameEn: 'Donut Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 76,
    active: true,
    products: items('donut-maker', [
      'Donut truyền thống (Plain Donut)',
      'Donut đường (Sprinkled Donut)',
      'Donut sô-cô-la (Crunchy Donut)',
      'Donut kem (Cream Donut)',
      'Donut thịt xông khói (Bacon Donut)',
      'Donut nhân mứt (Filled Donut)',
    ]),
  },
  {
    id: 'taco-kitchen',
    nameVi: 'Bếp Taco',
    nameEn: 'Taco Kitchen',
    imageUrl: '',
    group: 'food',
    unlockLevel: 77,
    active: true,
    products: items('taco-kitchen', [
      'Taco truyền thống (Taco)',
      'Taco cá (Fish Taco)',
      'Quesadilla',
      'Nachos',
      'Burrito',
    ]),
  },
  {
    id: 'omelet-station',
    nameVi: 'Quầy trứng cuộn',
    nameEn: 'Omelet Station',
    imageUrl: '',
    group: 'food',
    unlockLevel: 77,
    active: true,
    products: items('omelet-station', [
      'Trứng cuộn cổ điển (Plain Omelet)',
      'Trứng cuộn phô mai (Cheese Omelet)',
      'Trứng cuộn rau củ (Spring Omelet)',
      'Trứng cuộn sặc sỡ (Colorful Omelet)',
      'Trứng cuộn khoai tây (Potato Omelet)',
    ]),
  },
  {
    id: 'tea-stand',
    nameVi: 'Quầy trà',
    nameEn: 'Tea Stand',
    imageUrl: '',
    group: 'food',
    unlockLevel: 80,
    active: true,
    products: items('tea-stand', [
      'Trà xanh (Green Tea)',
      'Trà sữa (Milk Tea)',
      'Trà mật ong (Honey Tea)',
      'Trà chanh (Lemon Tea)',
      'Trà cam (Orange Tea)',
      'Trà đá (Iced Tea)',
      'Trà bạc hà (Mint Tea)',
      'Trà hoa cúc (Chamomile Tea)',
      'Trà đào (Peach Tea)',
      'Trà táo quế (Apple Ginger Tea)',
      'Trà lựu (Pomegranate Tea)',
    ]),
  },
  {
    id: 'fondue-pot',
    nameVi: 'Nồi lẩu phô mai',
    nameEn: 'Fondue Pot',
    imageUrl: '',
    group: 'food',
    unlockLevel: 81,
    active: true,
    products: items('fondue-pot', [
      'Lẩu sô-cô-la (Chocolate Fondue)',
      'Lẩu thịt xông khói (Bacon Fondue)',
      'Lẩu phô mai (Cheese Fondue)',
      'Lẩu trái cây cay (Spicy Fondue)',
      'Lẩu nhiệt đới (Tropical Fondue)',
    ]),
  },
  {
    id: 'deep-fryer',
    nameVi: 'Nồi chiên ngập dầu',
    nameEn: 'Deep Fryer',
    imageUrl: '',
    group: 'food',
    unlockLevel: 87,
    active: true,
    products: items('deep-fryer', [
      'Thịt xông khói chiên (Bacon Fries)',
      'Bánh rán Falafel (Falafel)',
      'Khoai tây chiên xoắn (Hand Pies)',
      'Ớt chiên giòn (Chili Poppers)',
      'Kẹo chiên (Fried Candy Bar)',
    ]),
  },
  {
    id: 'preservation-station',
    nameVi: 'Trạm đồ muối chua',
    nameEn: 'Preservation Station',
    imageUrl: '',
    group: 'food',
    unlockLevel: 91,
    active: true,
    products: items('preservation-station', [
      'Dưa leo muối (Pickles)',
      'Táo ngâm (Apple Cider)',
      'Kim chi (Kimchi)',
      'Cà chua sấy khô (Dried Fruit)',
      'Trái cây đóng hộp (Canned Fish)',
      'Thạch việt quất (Pickled Beets)',
    ]),
  },
  {
    id: 'fudge-shop',
    nameVi: 'Tiệm kẹo Fudge',
    nameEn: 'Fudge Shop',
    imageUrl: '',
    group: 'food',
    unlockLevel: 99,
    active: true,
    products: items('fudge-shop', [
      'Kẹo bơ đường (Rich Fudge)',
      'Kẹo Fudge bạc hà (Mint Fudge)',
      'Kẹo Fudge ớt (Chili Fudge)',
      'Kẹo Fudge chanh (Lemon Fudge)',
      'Kẹo Fudge đậu phộng (Peanut Fudge)',
    ]),
  },
  {
    id: 'yogurt-maker',
    nameVi: 'Máy làm sữa chua',
    nameEn: 'Yogurt Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 103,
    active: true,
    products: items('yogurt-maker', [
      'Sữa chua nguyên chất (Plain Yogurt)',
      'Sữa chua dâu (Strawberry Yogurt)',
      'Sữa chua nhiệt đới (Tropical Yogurt)',
    ]),
  },
  {
    id: 'stew-pot',
    nameVi: 'Nồi hầm',
    nameEn: 'Stew Pot',
    imageUrl: '',
    group: 'food',
    unlockLevel: 106,
    active: true,
    products: items('stew-pot', [
      'Đậu gà hầm (Chickpea Stew)',
      'Ớt hầm (Chili Stew)',
      'Mùa đông hầm (Winter Stew)',
    ]),
  },
  {
    id: 'cupcake-maker',
    nameVi: 'Máy làm Cupcake',
    nameEn: 'Cupcake Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 109,
    active: true,
    products: items('cupcake-maker', [
      'Cupcake nguyên bản (Plain Cupcake)',
      'Cupcake ổi (Guava Cupcake)',
      'Cupcake nhiệt đới (Tropical Cupcake)',
      'Cupcake bánh quy (Cookie Cupcake)',
    ]),
  },
  {
    id: 'waffle-maker',
    nameVi: 'Máy làm bánh Waffle',
    nameEn: 'Waffle Maker',
    imageUrl: '',
    group: 'food',
    unlockLevel: 114,
    active: true,
    products: items('waffle-maker', [
      'Waffle nguyên bản (Plain Waffle)',
      'Waffle mọng (Berry Waffle)',
      'Waffle sô-cô-la (Chocolate Waffle)',
      'Waffle sáng (Breakfast Waffle)',
    ]),
  },
  {
    id: 'porridge-bar',
    nameVi: 'Quầy cháo',
    nameEn: 'Porridge Bar',
    imageUrl: '',
    group: 'food',
    unlockLevel: 119,
    active: true,
    products: items('porridge-bar', [
      'Cháo táo (Apple Porridge)',
      'Cháo ngọt (Sweet Porridge)',
      'Cháo trái cây (Fruit Porridge)',
    ]),
  },
  {
    id: 'milkshake-bar',
    nameVi: 'Quầy sữa lắc',
    nameEn: 'Milkshake Bar',
    imageUrl: '',
    group: 'food',
    unlockLevel: 124,
    active: true,
    products: items('milkshake-bar', [
      'Sữa lắc vani (Vanilla Milkshake)',
      'Sữa lắc mocha (Mocha Milkshake)',
      'Sữa lắc trái cây (Fruity Milkshake)',
    ]),
  },

  // ==========================================================================
  // 2. TRANG SỨC (1 machine)
  // ==========================================================================
  {
    id: 'jeweler',
    nameVi: 'Tiệm trang sức',
    nameEn: 'Jeweler',
    imageUrl: '',
    group: 'jewelry',
    unlockLevel: 38,
    active: true,
    products: items('jeweler', [
      'Vòng tay (Bracelet)',
      'Vòng cổ (Necklace)',
      'Nhẫn kim cương (Diamond Ring)',
      'Vòng cổ sắt (Iron Bracelet)',
      'Vòng hoa (Flower Pendant)',
    ]),
  },

  // ==========================================================================
  // 3. THỎI / LUYỆN KIM (1 machine type — 5 bars)
  // ==========================================================================
  {
    id: 'smelter',
    nameVi: 'Lò luyện kim',
    nameEn: 'Smelter',
    imageUrl: '',
    group: 'smelter',
    unlockLevel: 24,
    active: true,
    products: items('smelter', [
      'Thỏi bạc (Silver Bar)',
      'Thỏi vàng (Gold Bar)',
      'Thỏi bạch kim (Platinum Bar)',
      'Than tinh luyện (Refined Coal)',
      'Thỏi sắt (Iron Bar)',
    ]),
  },

  // ==========================================================================
  // 4. NGUYÊN LIỆU & VẬT LIỆU CHẾ TẠO (14 machines)
  // ==========================================================================
  {
    id: 'feed-mill',
    nameVi: 'Máy nghiền thức ăn',
    nameEn: 'Feed Mill',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 3,
    active: true,
    products: items('feed-mill', [
      'Thức ăn gà (Chicken Feed)',
      'Thức ăn bò (Cow Feed)',
      'Thức ăn lợn (Pig Feed)',
      'Thức ăn cừu (Sheep Feed)',
      'Thức ăn dê (Goat Feed)',
      'Bó lúa mì (Wheat Bundle)',
      'Thức ăn thịt (Meat Bucket)',
    ]),
  },
  {
    id: 'dairy',
    nameVi: 'Xưởng sữa',
    nameEn: 'Dairy',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 6,
    active: true,
    products: items('dairy', [
      'Kem tươi (Cream)',
      'Bơ (Butter)',
      'Phô mai (Cheese)',
      'Phô mai dê (Goat Cheese)',
    ]),
  },
  {
    id: 'sugar-mill',
    nameVi: 'Nhà máy đường',
    nameEn: 'Sugar Mill',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 7,
    active: true,
    products: items('sugar-mill', [
      'Đường nâu (Brown Sugar)',
      'Đường trắng (White Sugar)',
      'Xi-rô (Syrup)',
    ]),
  },
  {
    id: 'loom',
    nameVi: 'Khung dệt',
    nameEn: 'Loom',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 17,
    active: true,
    products: items('loom', [
      'Áo len (Sweater)',
      'Vải cotton (Cotton Fabric)',
      'Áo len xanh (Blue Woolly Hat)',
      'Khăn choàng đỏ (Red Scarf)',
      'Vải hoa (Flower Shawl)',
    ]),
  },
  {
    id: 'sewing-machine',
    nameVi: 'Máy may',
    nameEn: 'Sewing Machine',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 19,
    active: true,
    products: items('sewing-machine', [
      'Áo sơ mi cotton (Cotton Shirt)',
      'Quần chaps len (Wooly Chaps)',
      'Váy tím (Violet Dress)',
      'Gối (Pillow)',
      'Chăn (Blanket)',
    ]),
  },
  {
    id: 'honey-extractor',
    nameVi: 'Máy quay mật ong',
    nameEn: 'Honey Extractor',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 39,
    active: true,
    products: items('honey-extractor', [
      'Mật ong (Honey)',
      'Sáp ong (Beeswax)',
    ]),
  },
  {
    id: 'candle-maker',
    nameVi: 'Máy làm nến',
    nameEn: 'Candle Maker',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 48,
    active: true,
    products: items('candle-maker', [
      'Nến dâu tây (Strawberry Candle)',
      'Nến mâm xôi (Raspberry Candle)',
      'Nến chanh (Lemon Candle)',
      'Nến hoa (Floral Candle)',
    ]),
  },
  {
    id: 'flower-shop',
    nameVi: 'Tiệm hoa',
    nameEn: 'Flower Shop',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 49,
    active: true,
    products: items('flower-shop', [
      'Bó hoa đồng nội (Rustic Bouquet)',
      'Bó hoa rực rỡ (Bright Bouquet)',
      'Bó hoa thanh lịch (Gracious Bouquet)',
      'Bó hoa kẹo (Candy Bouquet)',
      'Bó hoa sinh nhật (Birthday Bouquet)',
      'Bó hoa mềm mại (Soft Bouquet)',
      'Bó hoa chay (Veggie Bouquet)',
    ]),
  },
  {
    id: 'pasta-maker',
    nameVi: 'Máy làm mì tươi',
    nameEn: 'Pasta Maker',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 67,
    active: true,
    products: items('pasta-maker', [
      'Mì tươi (Fresh Pasta)',
      'Bún gạo (Rice Noodles)',
    ]),
  },
  {
    id: 'essential-oils-lab',
    nameVi: 'Phòng tinh dầu',
    nameEn: 'Essential Oils Lab',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 68,
    active: true,
    products: items('essential-oils-lab', [
      'Tinh dầu chanh (Lemon Essential Oil)',
      'Tinh dầu bạc hà (Mint Essential Oil)',
      'Tinh dầu hoa cúc (Chamomile Essential Oil)',
    ]),
  },
  {
    id: 'hat-maker',
    nameVi: 'Tiệm mũ',
    nameEn: 'Hat Maker',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 70,
    active: true,
    products: items('hat-maker', [
      'Mũ chuông (Cloche Hat)',
      'Mũ chóp cao (Top Hat)',
      'Mũ nắng (Sun Hat)',
      'Mũ hoa (Flower Crown)',
    ]),
  },
  {
    id: 'bath-kiosk',
    nameVi: 'Quầy mỹ phẩm tắm',
    nameEn: 'Bath Kiosk',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 84,
    active: true,
    products: items('bath-kiosk', [
      'Xà phòng chanh (Lemon Lotion)',
      'Mặt nạ mật ong (Honey Mask)',
      'Xà phòng tẩy tế bào (Exfoliating Soap)',
      'Xà phòng mật ong (Honey Soap)',
      'Nước hoa hồng (Floral Soap)',
    ]),
  },
  {
    id: 'pottery-studio',
    nameVi: 'Xưởng gốm',
    nameEn: 'Pottery Studio',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 94,
    active: true,
    products: items('pottery-studio', [
      'Ấm trà gốm (Tea Pot)',
      'Cốc gốm (Potted Plant)',
      'Bình đất nung (Clay Mug)',
    ]),
  },
  {
    id: 'perfumerie',
    nameVi: 'Tiệm nước hoa',
    nameEn: 'Perfumerie',
    imageUrl: '',
    group: 'ingredients',
    unlockLevel: 110,
    active: true,
    products: items('perfumerie', [
      'Nước hoa tươi mát (Fresh Diffuser)',
      'Nước hoa dịu nhẹ (Soothing Pad)',
      'Nước hoa cam chanh (Citrus Perfume)',
    ]),
  },
];

export function mergeMachinesWithDefaults(
  saved: ProductionMachine[] | null | undefined
): ProductionMachine[] {
  const byId = new Map<string, ProductionMachine>();
  for (const def of DEFAULT_PRODUCTION_MACHINES) {
    byId.set(def.id, {
      ...def,
      products: [...def.products],
    });
  }
  if (Array.isArray(saved)) {
    for (const item of saved) {
      if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
      const id = item.id.trim();
      const existing = byId.get(id);
      if (existing) {
        byId.set(id, {
          ...existing,
          nameVi: item.nameVi?.trim() || existing.nameVi,
          nameEn: item.nameEn?.trim() || existing.nameEn,
          imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl.trim() : existing.imageUrl,
          group: item.group || existing.group,
          unlockLevel:
            typeof item.unlockLevel === 'number' && Number.isFinite(item.unlockLevel)
              ? item.unlockLevel
              : existing.unlockLevel,
          products:
            Array.isArray(item.products) && item.products.length > 0
              ? item.products
              : existing.products,
          active: typeof item.active === 'boolean' ? item.active : existing.active,
        });
      } else {
        byId.set(id, {
          id,
          nameVi: item.nameVi?.trim() || id,
          nameEn: item.nameEn?.trim() || item.nameVi?.trim() || id,
          imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '',
          group: item.group || 'food',
          unlockLevel:
            typeof item.unlockLevel === 'number' && Number.isFinite(item.unlockLevel)
              ? item.unlockLevel
              : undefined,
          products: Array.isArray(item.products) ? item.products : [],
          active: item.active !== false,
        });
      }
    }
  }
  return Array.from(byId.values());
}

const KEYWORD_RULES: Array<{ machineId: string; patterns: RegExp[] }> = [
  {
    machineId: MIXED_FOOD_MACHINE_ID,
    patterns: [/lộn\s*xộn/i, /lon\s*xon/i, /\bFOOD-1K\b/i, /\bFOOD-10K\b/i, /\bmixed\b/i],
  },
  {
    machineId: 'jeweler',
    patterns: [/nhẫn/i, /vòng\s*cổ/i, /vòng\s*tay/i, /trang\s*sức/i, /\bring\b/i, /bracelet/i, /necklace/i, /jewel/i],
  },
  {
    machineId: 'smelter',
    patterns: [/thỏi\s*(bạc|vàng|bạch\s*kim|sắt)/i, /than\s*tinh\s*luyện/i, /\b(silver|gold|platinum|iron)\s*bar\b/i, /refined\s*coal/i, /lò\s*luyện/i],
  },
  {
    machineId: 'ice-cream-maker',
    patterns: [/chén\s*kem/i, /\bkem\b/i, /\bice\b/i, /popsicl/i, /sorbet/i, /affogato/i],
  },
  {
    machineId: 'bakery',
    patterns: [/bánh\s*mì/i, /bánh\s*quy/i, /pizza/i, /muffin/i, /macaroon/i, /\bbread\b/i, /\bcookie\b/i],
  },
  {
    machineId: 'popcorn-pot',
    patterns: [/bỏng\s*ngô/i, /popcorn/i, /snack\s*mix/i],
  },
  {
    machineId: 'bbq-grill',
    patterns: [/bánh\s*kếp/i, /pancake/i, /hamburger/i, /fish\s*burger/i, /bbq/i, /xông\s*khói\s*và\s*trứng/i, /lobster\s*skewer/i],
  },
  {
    machineId: 'pie-oven',
    patterns: [/bánh\s*nướng/i, /\bpie\b/i, /casserole/i, /tart/i],
  },
  {
    machineId: 'cake-oven',
    patterns: [/bánh\s*kem/i, /\bcake\b/i, /cheesecake/i],
  },
  {
    machineId: 'juice-press',
    patterns: [/nước\s*ép/i, /\bjuice\b/i],
  },
  {
    machineId: 'jam-maker',
    patterns: [/\bmứt\b/i, /\bjam\b/i, /marmalade/i],
  },
  {
    machineId: 'coffee-kiosk',
    patterns: [/cà\s*phê/i, /espresso/i, /latte/i, /mocha/i, /hot\s*chocolate/i],
  },
  {
    machineId: 'soup-kitchen',
    patterns: [/\bsúp\b/i, /\bsoup\b/i],
  },
  {
    machineId: 'candy-machine',
    patterns: [/kẹo\s*bông/i, /kẹo\s*mút/i, /kẹo\s*dẻo/i, /kẹo\s*bơ/i, /toffee/i, /lollipop/i, /jelly\s*bean/i, /caramel\s*apple/i, /cotton\s*candy/i, /sô-?cô-?la/i],
  },
  {
    machineId: 'sauce-maker',
    patterns: [/nước\s*tương/i, /soy\s*sauce/i, /olive\s*oil/i, /mayonnaise/i, /lemon\s*curd/i, /\bsalsa\b/i, /dầu\s*ô\s*liu/i],
  },
  {
    machineId: 'sushi-bar',
    patterns: [/sushi/i, /rice\s*ball/i, /cơm\s*nắm/i],
  },
  {
    machineId: 'salad-bar',
    patterns: [/salad/i, /coleslaw/i, /veggie\s*platter/i],
  },
  {
    machineId: 'sandwich-bar',
    patterns: [/sandwich/i, /bagel/i, /toast/i, /wrap/i],
  },
  {
    machineId: 'smoothie-mixer',
    patterns: [/sinh\s*tố/i, /smoothie/i],
  },
  {
    machineId: 'wok-kitchen',
    patterns: [/cơm\s*chiên/i, /fried\s*rice/i, /stir\s*fry/i, /pad\s*thai/i, /wok/i],
  },
  {
    machineId: 'pasta-kitchen',
    patterns: [/gnocchi/i, /lasagna/i, /carbonara/i, /lobster\s*pasta/i, /mì\s*ý/i],
  },
  {
    machineId: 'hot-dog-stand',
    patterns: [/hot\s*dog/i, /corn\s*dog/i, /tofu\s*dog/i],
  },
  {
    machineId: 'donut-maker',
    patterns: [/donut/i],
  },
  {
    machineId: 'taco-kitchen',
    patterns: [/taco/i, /quesadilla/i, /nachos/i, /burrito/i],
  },
  {
    machineId: 'omelet-station',
    patterns: [/trứng\s*cuộn/i, /omelet/i],
  },
  {
    machineId: 'tea-stand',
    patterns: [/\btrà\b/i, /\btea\b/i],
  },
  {
    machineId: 'fondue-pot',
    patterns: [/lẩu/i, /fondue/i],
  },
  {
    machineId: 'deep-fryer',
    patterns: [/falafel/i, /hand\s*pie/i, /poppers/i, /chiên\s*ngập\s*dầu/i],
  },
  {
    machineId: 'preservation-station',
    patterns: [/kim\s*chi/i, /kimchi/i, /pickl/i, /dưa\s*leo\s*muối/i, /apple\s*cider/i],
  },
  {
    machineId: 'fudge-shop',
    patterns: [/fudge/i],
  },
  {
    machineId: 'yogurt-maker',
    patterns: [/sữa\s*chua/i, /yogurt/i],
  },
  {
    machineId: 'stew-pot',
    patterns: [/\bhầm\b/i, /\bstew\b/i],
  },
  {
    machineId: 'cupcake-maker',
    patterns: [/cupcake/i],
  },
  {
    machineId: 'waffle-maker',
    patterns: [/waffle/i],
  },
  {
    machineId: 'porridge-bar',
    patterns: [/\bcháo\b/i, /porridge/i],
  },
  {
    machineId: 'milkshake-bar',
    patterns: [/sữa\s*lắc/i, /milkshake/i],
  },
  {
    machineId: 'dairy',
    patterns: [/phô\s*mai/i, /\bcheese\b/i, /\bbutter\b/i, /\bbơ\b/i, /xưởng\s*sữa/i, /\bcream\b/i],
  },
  {
    machineId: 'sugar-mill',
    patterns: [/đường\s*(nâu|trắng)/i, /brown\s*sugar/i, /white\s*sugar/i, /xi-?rô/i, /syrup/i],
  },
  {
    machineId: 'feed-mill',
    patterns: [/thức\s*ăn\s*(gà|bò|lợn|cừu|dê)/i, /wheat\s*bundle/i, /feed/i],
  },
  {
    machineId: 'loom',
    patterns: [/áo\s*len/i, /khăn\s*choàng/i, /cotton\s*fabric/i, /vải\s*cotton/i, /\bscarf\b/i, /sweater/i],
  },
  {
    machineId: 'sewing-machine',
    patterns: [/sơ\s*mi/i, /váy\s*tím/i, /\bchăn\b/i, /\bgối\b/i, /pillow/i, /blanket/i, /wooly\s*chaps/i],
  },
  {
    machineId: 'honey-extractor',
    patterns: [/mật\s*ong/i, /sáp\s*ong/i, /beeswax/i, /\bhoney\b/i],
  },
  {
    machineId: 'candle-maker',
    patterns: [/\bnến\b/i, /candle/i],
  },
  {
    machineId: 'flower-shop',
    patterns: [/bó\s*hoa/i, /bouquet/i, /tiệm\s*hoa/i],
  },
  {
    machineId: 'pasta-maker',
    patterns: [/mì\s*tươi/i, /bún\s*gạo/i, /fresh\s*pasta/i, /rice\s*noodle/i],
  },
  {
    machineId: 'essential-oils-lab',
    patterns: [/tinh\s*dầu/i, /essential\s*oil/i],
  },
  {
    machineId: 'hat-maker',
    patterns: [/mũ\s*(chuông|chóp|nắng|hoa)/i, /cloche/i, /top\s*hat/i, /sun\s*hat/i, /flower\s*crown/i],
  },
  {
    machineId: 'bath-kiosk',
    patterns: [/xà\s*phòng/i, /mặt\s*nạ/i, /lotion/i, /soap/i, /honey\s*mask/i],
  },
  {
    machineId: 'pottery-studio',
    patterns: [/gốm/i, /tea\s*pot/i, /clay\s*mug/i, /potted\s*plant/i],
  },
  {
    machineId: 'perfumerie',
    patterns: [/nước\s*hoa/i, /perfume/i, /diffuser/i, /soothing\s*pad/i],
  },
];

export function inferMachineIdForService(
  svc: Pick<ServicePackage, 'code' | 'title' | 'machineId'>
): string | null {
  if (typeof svc.machineId === 'string' && svc.machineId.trim()) {
    return svc.machineId.trim();
  }
  const haystack = `${svc.code ?? ''} ${svc.title ?? ''}`;
  for (const rule of KEYWORD_RULES) {
    if (rule.patterns.some((re) => re.test(haystack))) {
      return rule.machineId;
    }
  }
  return null;
}

export function resolveServiceMachineId(
  svc: Pick<ServicePackage, 'id' | 'code' | 'title' | 'machineId'>,
  serviceMachineMap?: Record<string, string>
): string {
  const mapped =
    serviceMachineMap?.[svc.id] ??
    serviceMachineMap?.[svc.code] ??
    serviceMachineMap?.[svc.code.toUpperCase()];
  if (mapped === '') return '';
  if (typeof mapped === 'string' && mapped.trim()) {
    return mapped.trim();
  }
  return inferMachineIdForService(svc) ?? '';
}

export function slugifyMachineId(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
