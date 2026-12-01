const rows = `
LWS-CN96|Track Jacket Stitching|Standard Stitching Raglan
LWS-CN95|Track Jacket Stitching|Standard Stitching
LWS-CN86|Track Pants Stitching|Standard Stitching
LWS-CN212|Track Pants Stitching|Stitching with Cuffs
LWS-CN151|Windbreaker Stitching|Standard Construction with Side-Panel and invisible Pockets
LWS-CN203|T-Shirt Stitching|Standard Stitching with Rib Cuffs
LWS-CN130|T-Shirt Stitching|Raw Edge Stitching, Raglan
LWS-CN129|T-Shirt Stitching|Flatlock Stitching, Raglan
LWS-CN128|T-Shirt Stitching|Standard Stitching, Raglan
LWS-CN37|T-Shirt Stitching|Standard Stitching, No Sleeve
LWS-CN127|T-Shirt Stitching|Raw Edge Stitching
LWS-CN126|T-Shirt Stitching|Flatlock Stitching
LWS-CN133|Performance Shorts Stitching|Standard Stitching
LWS-CN138|Performance Shorts Stitching|Lining Basic
LWS-CN134|Performance Shorts Stitching|Lining Standard
LWS-CN121|Long Sleeve Stitching|Flatlock Stitching, Regular with Cuffs
LWS-CN123|Long Sleeve Stitching|Flatlock Stitching, Raglan with Cuffs
LWS-CN125|Long Sleeve Stitching|Flatlock Stitching, Raglan
LWS-CN118|Long Sleeve Stitching|Flatlock Stitching, Regular
LWS-CN120|Long Sleeve Stitching|Standard Stitching, Regular with Cuffs
LWS-CN122|Long Sleeve Stitching|Standard Stitching, Raglan with Cuffs
LWS-CN124|Long Sleeve Stitching|Standard Stitching, Raglan
LWS-CN119|Long Sleeve Stitching|Standard Stitching, Regular
LWS-CN193|Cap Closings|Plastic Clip
LWS-CN192|Cap Closings|Snap Back
LWS-CN94|Cap Closings|Velcro
LWS-CN93|Cap Closings|Elastic
LWS-CN90|Cap Closings|Metal Buckle V4
LWS-CN89|Cap Closings|Metal Buckle V3
LWS-CN88|Cap Closings|Metal Buckle V2
LWS-CN87|Cap Closings|Metal Buckle V1
LWS-CN185|Sweatpants Stitching|Standard Stitching Shorts
LWS-CN136|Sweatpants Stitching|Standard Stitching with Cuffs
LWS-CN137|Sweatpants Stitching|Standard Stitching
LWS-CN102|Jacket Pockets|Cargo Pockets
LWS-CN174|Jacket Pockets|Denim Pockets
LWS-CN101|Jacket Pockets|Patch Pockets
LWS-CN103|Jacket Pockets|Chest Zip Pocket
LWS-CN99|Jacket Pockets|Welt Pockets with Zipper
LWS-CN100|Jacket Pockets|Zip Pockets
LWS-CN97|Jacket Pockets|Double Welt Pockets
LWS-CN98|Jacket Pockets|Welt Pockets
LWS-CN104|Jacket Pockets|Chest Patch Pocket
LWS-CN105|Jacket Pockets|Kangaroo Pocket
LWS-CN85|Workwear Jacket Stitching|Standard Stitching
LWS-CN110|Workwear Jacket Stitching|Standard Stitching, Rib Cuffs
LWS-CN111|Workwear Jacket Stitching|Standard Stitching, Hooded with Rib Cuffs
LWS-CN176|Jacket Lining|No lining
LWS-CN108|Jacket Lining|Full Body Lining
LWS-CN107|Jacket Lining|Front Lining
LWS-CN106|Jacket Lining|Pocket Lining / No Body Lining
LWS-CN158|Jacket Lining|Full Body Lining incl Hood
LWS-CN157|Jacket Lining|Pocket Lining Only
LWS-CN175|Denim Jacket Stitching|Standard Denim Jacket Stitching
LWS-CN148|Cap Construction|Standard Construction 5 Panel
LWS-CN147|Cap Construction|Standard Construction 6 Panel
LWS-CN150|Cap Construction|Standard Construction Military Cap
LWS-CN149|Cap Construction|Standard Construction 5 Panel V2
LWS-CN79|Drawcords|Drawcord Inside
LWS-CN80|Drawcords|Drawcord Outside
LWS-CN53|Drawcords|Drawcord
LWS-CN159|Pants Pockets|Track Pants Standard Front Pocket
LWS-CN171|Pants Pockets|Welt Back Pockets Chino Pants
LWS-CN172|Pants Pockets|Vertical Chino Pants Pockets
LWS-CN167|Pants Pockets|Straight Jeans Pockets
LWS-CN166|Pants Pockets|Curved Jeans Pockets
LWS-CN168|Pants Pockets|Vertical Jeans Pockets
LWS-CN169|Pants Pockets|Back Pockets Jeans
LWS-CN78|Pants Pockets|2x Back Pockets, Sweatpants
LWS-CN77|Pants Pockets|Back Pocket Left, Sweatpants
LWS-CN76|Pants Pockets|Back Pocket Right, Sweatpants
LWS-CN74|Pants Pockets|Front Pocket, Vertical Straight, Sweatpants
LWS-CN75|Pants Pockets|Front Pocket, Horizontal Curved, Sweatpants
LWS-CN73|Pants Pockets|Front Pocket, Side-seam, Sweatpants
LWS-CN146|Sports Bra Construction|Sports Bra Standard Stitching
LWS-CN145|Sports Bra Construction|Bra Inserts Removable
LWS-CN144|Sports Bra Construction|Bra Inserts Sewn-In (High Support)
LWS-CN52|Half Zip Stitching|Top Stitching, Raglan
LWS-CN51|Half Zip Stitching|Without Top Stitching, Raglan
LWS-CN49|Half Zip Stitching|Without Top Stitching
LWS-CN50|Half Zip Stitching|Top Stitching
LWS-CN32|Zip-Hoodie Stitching|Without Top Stitching, Raglan
LWS-CN33|Zip-Hoodie Stitching|Top Stitching, Raglan
LWS-CN30|Zip-Hoodie Stitching|Without Top Stitching
LWS-CN31|Zip-Hoodie Stitching|Top Stitching
LWS-CN23|Crewneck Stitching|Top Stitching, Raglan
LWS-CN22|Crewneck Stitching|Without Top Stitching, Raglan
LWS-CN20|Crewneck Stitching|Without Top Stitching
LWS-CN21|Crewneck Stitching|Top Stitching
LWS-CN27|Hoodie Stitching|Top Stitching, Raglan
LWS-CN26|Hoodie Stitching|Without Top Stitching, Raglan
LWS-CN24|Hoodie Stitching|Without Top Stitching
LWS-CN25|Hoodie Stitching|Top Stitching
LWS-CN143|Jacket Cuffs|Adjustable Waistband with Buckles
LWS-CN156|Jacket Cuffs|Cuff with Velcro Adjustment
LWS-CN155|Jacket Cuffs|Cuffs with Elastic Binding
LWS-CN142|Jacket Cuffs|Cuff with Button Closure
LWS-CN141|Jacket Cuffs|Cuff with adjustable Snap Closing
LWS-CN132|Polo Stitching|Standard Stitching with Rib Cuffs
LWS-CN131|Polo Stitching|Standard Stitching with Hem
LWS-CN69|Performance T-Shirt Stitching|Standard Stitching, Flatlock
LWS-CN64|Performance T-Shirt Stitching|Flatlock Stitching
LWS-CN63|Performance T-Shirt Stitching|Standard Stitching
LWS-CN71|Performance Long Sleeve Stitching|Standard Stitching, Flatlock
LWS-CN81|Performance Long Sleeve Stitching|Flatlock Stitching
LWS-CN72|Performance Long Sleeve Stitching|Standard Stitching
LWS-CN112|Collar Construction|Polo Collar, Flatknit
LWS-CN62|Collar Construction|Mock Neck, Rib Collar
LWS-CN61|Collar Construction|Mock Neck, Self Fabric Collar
LWS-CN139|Side slits|Side slit standard, stitched
LWS-CN140|Side slits|Side slit, bonded
LWS-CN170|Chino Pants Stitching|Chino Pants Standard Stitching
LWS-CN165|Jeans Stitching|Jeans Standard Stitching
LWS-CN164|Shirt Stitching|Cuff with Slit and Button Adjustment
LWS-CN163|Shirt Stitching|Shirt Short Sleeve Back Yoke
LWS-CN162|Shirt Stitching|Shirt Long Sleeve Back Yoke
LWS-CN161|Shirt Stitching|Button Down Shirt Short Sleeve Standard Stitching
LWS-CN160|Shirt Stitching|Button Down Shirt Long Sleeve Standard Stitching
LWS-CN109|Elastic Adjustments|Double Fold Hem with Elastic Cord & Stopper
LWS-CN154|Elastic Adjustments|Hood with Elastic Adjustment, Front + Back
LWS-CN153|Elastic Adjustments|Hood with Elastic Adjustment, Front
LWS-CN152|Elastic Adjustments|Hood with Elastic Adjustment, Back
LWS-CN57|Zip Construction|Exposed Zipper
LWS-CN58|Zip Construction|Hidden Zipper
LWS-CN60|Zip Construction|Covered Zipper Tape Inside
LWS-CN59|Zip Construction|Exposed Zipper Tape Inside
LWS-CN54|Hood Construction|Hood Construction V1
LWS-CN55|Hood Construction|Hood Construction V2
LWS-CN56|Hood Construction|Hood Construction V3
LWS-CN38|Tank Top Stitching|Standard Stitching
LWS-CN135|Racing Singlet Stitching|Standard Stitching
LWS-CN117|Cap Front Panel Structure|Structured Front
LWS-CN116|Cap Front Panel Structure|Unstructured Front
LWS-CN82|Bomber Jacket Stitching|Standard Stiching
LWS-CN70|Half Tights Stitching|Standard Stitching
LWS-CN68|Short Leggings Stitching|Standard Stitching with Pocket, Flatlock
LWS-CN67|Short Leggings Stitching|Standard Stitching, Flatlock
LWS-CN66|Leggings Stitching|Standard Stitching with Pocket, Flatlock
LWS-CN65|Leggings Stitching|Standard Stitching, Flatlock
`;

export default rows.trim().split('\n').map((row) => {
  const [id, group, ...name] = row.split('|');
  return { id, group, name: name.join('|') };
});
