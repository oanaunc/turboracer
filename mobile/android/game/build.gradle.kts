plugins { id("com.android.asset-pack") }
assetPack {
    packName = "game"
    dynamicDelivery { deliveryType = "install-time" }
}
