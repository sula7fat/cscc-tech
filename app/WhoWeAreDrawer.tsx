"use client";

import React from "react";

const WHO_WE_ARE_TEXT =
  "we are the most loved , number one club in universite of saad dahlab blida 1 , mostly known as computer science community club , founded in 2012 by a collection of talented and hard working students looking to build  a foundation on multiple real life cases of various criteria ";

export function WhoWeAreDrawer() {
  return (
    <div className="blog-who-we-are-wrap">
      <p id="who-we-are-paragraph" className="blog-who-we-are-text">
        {WHO_WE_ARE_TEXT}
      </p>
    </div>
  );
}